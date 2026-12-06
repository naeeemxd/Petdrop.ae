import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  Boxes,
  CheckCircle2,
  Download,
  PackagePlus,
  Search,
  SlidersHorizontal,
  TrendingUp,
  X,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  adminAdjustStock,
  adminBulkRestock,
} from '../../services/firestoreService';
import type {
  Category,
  InventoryMovement,
  InventoryRecord,
  Product,
} from '../../types/petdrop';
import { getProductCategoryIds } from '../../utils/catalogHelpers';
import { SafeImage } from '../common/SafeImage';

export interface AdminInventoryPanelProps {
  products: Product[];
  categories: Category[];
  inventory: InventoryRecord[];
  movements: InventoryMovement[];
  actorUid: string;
  formatPrice: (aedAmount: number) => string;
  onRefreshAll: () => Promise<void> | void;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'info') => void;
  onAdjustStock?: typeof adminAdjustStock;
  onBulkRestock?: typeof adminBulkRestock;
}

type StockHealthFilter = 'all' | 'healthy' | 'low' | 'out';
type StockSortKey = 'stock_asc' | 'value_desc' | 'name_asc' | 'sku_asc';
type CategoryChartMode = 'units' | 'value' | 'threshold_gap';
type AdjustMode = 'restock' | 'set_exact' | 'damaged' | 'order_fulfillment';

interface EnrichedSkuRow {
  product: Product;
  onHand: number;
  reserved: number;
  reorderThreshold: number;
  supplierName: string;
  retailValue: number;
  health: 'healthy' | 'low' | 'out';
  primaryCategoryName: string;
  categoryIds: string[];
}

function formatMovementTime(raw: unknown): string {
  if (!raw) return 'Just now';
  try {
    if (typeof raw === 'string' || typeof raw === 'number') {
      const d = new Date(raw);
      return Number.isNaN(d.getTime())
        ? '—'
        : d.toLocaleString('en-AE', { dateStyle: 'medium', timeStyle: 'short' });
    }
    if (typeof raw === 'object') {
      const ts = raw as { toDate?: () => Date; seconds?: number };
      if (typeof ts.toDate === 'function') {
        return ts.toDate().toLocaleString('en-AE', { dateStyle: 'medium', timeStyle: 'short' });
      }
      if (typeof ts.seconds === 'number' && Number.isFinite(ts.seconds)) {
        return new Date(ts.seconds * 1000).toLocaleString('en-AE', {
          dateStyle: 'medium',
          timeStyle: 'short',
        });
      }
    }
  } catch {
    return '—';
  }
  return '—';
}

function formatReasonLabel(reason: InventoryMovement['reason']): string {
  switch (reason) {
    case 'restock':
      return 'Restock';
    case 'order_reservation':
      return 'Order Reservation';
    case 'order_fulfillment':
      return 'Order Fulfillment';
    case 'cancellation_release':
      return 'Cancellation Release';
    case 'manual_adjustment':
      return 'Manual Adjustment';
    case 'damaged':
      return 'Damaged / Write-Off';
    default:
      return reason;
  }
}

export function AdminInventoryPanel({
  products,
  categories,
  inventory,
  movements,
  actorUid,
  formatPrice,
  onRefreshAll,
  onNotify,
  onAdjustStock = adminAdjustStock,
  onBulkRestock = adminBulkRestock,
}: AdminInventoryPanelProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [healthFilter, setHealthFilter] = useState<StockHealthFilter>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [sortBy, setSortBy] = useState<StockSortKey>('stock_asc');
  const [categoryChartMode, setCategoryChartMode] = useState<CategoryChartMode>('units');
  const [movementFilter, setMovementFilter] = useState<'ALL' | InventoryMovement['reason']>('ALL');

  const [busyProductId, setBusyProductId] = useState<string | null>(null);
  const [modalRow, setModalRow] = useState<EnrichedSkuRow | null>(null);
  const [adjustMode, setAdjustMode] = useState<AdjustMode>('restock');
  const [adjustAmount, setAdjustAmount] = useState<string>('10');
  const [modalThreshold, setModalThreshold] = useState<string>('10');
  const [modalSupplier, setModalSupplier] = useState<string>('PetDrop UAE Distribution');
  const [modalNote, setModalNote] = useState<string>('');
  const [savingModal, setSavingModal] = useState(false);

  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkUnits, setBulkUnits] = useState<string>('15');
  const [bulkBusy, setBulkBusy] = useState(false);

  const categoryNameMap = useMemo(() => {
    const map = new Map<string, string>();
    categories.forEach((cat) => map.set(cat.id, cat.name));
    return map;
  }, [categories]);

  const inventoryMap = useMemo(() => {
    const map = new Map<string, InventoryRecord>();
    inventory.forEach((rec) => map.set(rec.product_id || rec.id, rec));
    return map;
  }, [inventory]);

  const enrichedRows = useMemo<EnrichedSkuRow[]>(() => {
    return products.map((product) => {
      const inv = inventoryMap.get(product.id);
      const onHand = Math.max(0, Number(product.stock ?? inv?.quantity_on_hand ?? 0));
      const reserved = Math.max(0, Number(inv?.reserved_quantity ?? 0));
      const reorderThreshold = Math.max(1, Number(inv?.reorder_threshold ?? 10));
      const supplierName = inv?.supplier_name?.trim() || 'PetDrop UAE Distribution';
      const health: EnrichedSkuRow['health'] =
        onHand <= 0 ? 'out' : onHand <= reorderThreshold ? 'low' : 'healthy';
      const categoryIds = getProductCategoryIds(product);
      const primaryCategoryName =
        categoryNameMap.get(product.category_id) ||
        categoryNameMap.get(categoryIds[0] || '') ||
        'Uncategorized';
      return {
        product,
        onHand,
        reserved,
        reorderThreshold,
        supplierName,
        retailValue: Number((onHand * Number(product.price || 0)).toFixed(2)),
        health,
        primaryCategoryName,
        categoryIds,
      };
    });
  }, [products, inventoryMap, categoryNameMap]);

  const kpis = useMemo(() => {
    const totalUnits = enrichedRows.reduce((sum, r) => sum + r.onHand, 0);
    const totalValue = enrichedRows.reduce((sum, r) => sum + r.retailValue, 0);
    const healthyCount = enrichedRows.filter((r) => r.health === 'healthy').length;
    const lowCount = enrichedRows.filter((r) => r.health === 'low').length;
    const outCount = enrichedRows.filter((r) => r.health === 'out').length;
    const incomingUnits = movements
      .filter((m) => Number(m.delta) > 0)
      .reduce((sum, m) => sum + Number(m.delta), 0);
    const outgoingUnits = movements
      .filter((m) => Number(m.delta) < 0)
      .reduce((sum, m) => sum + Math.abs(Number(m.delta)), 0);
    return {
      skuCount: enrichedRows.length,
      totalUnits,
      totalValue,
      healthyCount,
      lowCount,
      outCount,
      alertCount: lowCount + outCount,
      incomingUnits,
      outgoingUnits,
    };
  }, [enrichedRows, movements]);

  const categoryChartData = useMemo(() => {
    const cats = categories.filter((c) => c.active !== false).slice(0, 8);
    return cats.map((cat) => {
      const matches = enrichedRows.filter((r) => r.categoryIds.includes(cat.id));
      const units = matches.reduce((s, r) => s + r.onHand, 0);
      const value = Math.round(matches.reduce((s, r) => s + r.retailValue, 0));
      const thresholdGap = matches.reduce(
        (s, r) => s + Math.max(0, r.reorderThreshold - r.onHand),
        0,
      );
      return {
        name: cat.name.length > 14 ? `${cat.name.slice(0, 13)}…` : cat.name,
        fullName: cat.name,
        units,
        value,
        thresholdGap,
        skus: matches.length,
      };
    });
  }, [categories, enrichedRows]);

  const healthPieData = useMemo(
    () =>
      [
        { name: 'Healthy', value: kpis.healthyCount, color: '#285943' },
        { name: 'Low Stock', value: kpis.lowCount, color: '#E87A24' },
        { name: 'Out of Stock', value: kpis.outCount, color: '#C94A29' },
      ].filter((slice) => slice.value > 0),
    [kpis],
  );

  const skuComparisonData = useMemo(() => {
    const sorted = [...enrichedRows]
      .sort((a, b) => {
        const aGap = a.onHand - a.reorderThreshold;
        const bGap = b.onHand - b.reorderThreshold;
        return aGap - bGap;
      })
      .slice(0, 7);
    return sorted.map((r) => ({
      sku: r.product.sku,
      name:
        r.product.name.length > 18
          ? `${r.product.name.slice(0, 17)}…`
          : r.product.name,
      onHand: r.onHand,
      threshold: r.reorderThreshold,
    }));
  }, [enrichedRows]);

  const movementReasonChartData = useMemo(() => {
    const buckets = new Map<InventoryMovement['reason'], { added: number; removed: number; count: number }>();
    movements.forEach((m) => {
      const current = buckets.get(m.reason) || { added: 0, removed: 0, count: 0 };
      const delta = Number(m.delta || 0);
      if (delta >= 0) current.added += delta;
      else current.removed += Math.abs(delta);
      current.count += 1;
      buckets.set(m.reason, current);
    });
    return Array.from(buckets.entries()).map(([reason, vals]) => ({
      reason: formatReasonLabel(reason),
      added: vals.added,
      removed: vals.removed,
      count: vals.count,
    }));
  }, [movements]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = enrichedRows.filter((row) => {
      if (healthFilter !== 'all' && row.health !== healthFilter) return false;
      if (categoryFilter !== 'ALL' && !row.categoryIds.includes(categoryFilter)) return false;
      if (!q) return true;
      return (
        row.product.sku.toLowerCase().includes(q) ||
        row.product.name.toLowerCase().includes(q) ||
        row.supplierName.toLowerCase().includes(q) ||
        row.primaryCategoryName.toLowerCase().includes(q)
      );
    });

    return list.sort((a, b) => {
      if (sortBy === 'stock_asc') return a.onHand - b.onHand;
      if (sortBy === 'value_desc') return b.retailValue - a.retailValue;
      if (sortBy === 'name_asc') return a.product.name.localeCompare(b.product.name);
      return a.product.sku.localeCompare(b.product.sku);
    });
  }, [enrichedRows, searchQuery, healthFilter, categoryFilter, sortBy]);

  const filteredMovements = useMemo(() => {
    if (movementFilter === 'ALL') return movements;
    return movements.filter((m) => m.reason === movementFilter);
  }, [movements, movementFilter]);

  const lowStockRows = useMemo(
    () => enrichedRows.filter((r) => r.health === 'low' || r.health === 'out'),
    [enrichedRows],
  );

  const openAdjustModal = (row: EnrichedSkuRow) => {
    setModalRow(row);
    setAdjustMode('restock');
    setAdjustAmount('10');
    setModalThreshold(String(row.reorderThreshold));
    setModalSupplier(row.supplierName);
    setModalNote('');
  };

  const handleQuickAdjust = async (row: EnrichedSkuRow, delta: number) => {
    const nextStock = Math.max(0, row.onHand + delta);
    const actualDelta = nextStock - row.onHand;
    if (actualDelta === 0 && delta < 0) {
      onNotify(`${row.product.sku} is already at 0 units.`, 'info');
      return;
    }
    setBusyProductId(row.product.id);
    try {
      await onAdjustStock(
        row.product.id,
        row.product.sku,
        nextStock,
        actualDelta,
        actualDelta >= 0 ? 'restock' : 'manual_adjustment',
        actorUid,
        actualDelta >= 0
          ? `Quick +${actualDelta} restock`
          : `Quick ${actualDelta} adjustment`,
        {
          reorderThreshold: row.reorderThreshold,
          reservedQuantity: row.reserved,
          supplierName: row.supplierName,
        },
      );
      await onRefreshAll();
      onNotify(
        `${row.product.sku} updated to ${nextStock} units (${actualDelta >= 0 ? `+${actualDelta}` : actualDelta}).`,
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Stock adjustment failed.', 'error');
    } finally {
      setBusyProductId(null);
    }
  };

  const computeModalTargetStock = (): { nextStock: number; delta: number; reason: InventoryMovement['reason'] } => {
    if (!modalRow) {
      return { nextStock: 0, delta: 0, reason: 'manual_adjustment' };
    }
    const rawQty = Math.max(0, Math.round(Number(adjustAmount) || 0));
    if (adjustMode === 'restock') {
      const next = modalRow.onHand + rawQty;
      return { nextStock: next, delta: rawQty, reason: 'restock' };
    }
    if (adjustMode === 'damaged') {
      const next = Math.max(0, modalRow.onHand - rawQty);
      return { nextStock: next, delta: next - modalRow.onHand, reason: 'damaged' };
    }
    if (adjustMode === 'order_fulfillment') {
      const next = Math.max(0, modalRow.onHand - rawQty);
      return { nextStock: next, delta: next - modalRow.onHand, reason: 'order_fulfillment' };
    }
    return {
      nextStock: rawQty,
      delta: rawQty - modalRow.onHand,
      reason: 'manual_adjustment',
    };
  };

  const handleSaveModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!modalRow) return;
    const { nextStock, delta, reason } = computeModalTargetStock();
    const threshold = Math.max(0, Math.round(Number(modalThreshold) || 10));
    const supplier = modalSupplier.trim() || 'PetDrop UAE Distribution';
    const fallbackNote =
      reason === 'restock'
        ? `Restocked +${delta} units`
        : reason === 'damaged'
          ? `Marked ${Math.abs(delta)} units damaged`
          : reason === 'order_fulfillment'
            ? `Fulfilled ${Math.abs(delta)} units`
            : `Set stock count to ${nextStock} (threshold ${threshold})`;

    setSavingModal(true);
    try {
      await onAdjustStock(
        modalRow.product.id,
        modalRow.product.sku,
        nextStock,
        delta,
        reason,
        actorUid,
        modalNote.trim() || fallbackNote,
        {
          reorderThreshold: threshold,
          reservedQuantity: modalRow.reserved,
          supplierName: supplier,
        },
      );
      await onRefreshAll();
      onNotify(`Saved inventory update for ${modalRow.product.sku} (${nextStock} units).`);
      setModalRow(null);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to save inventory update.', 'error');
    } finally {
      setSavingModal(false);
    }
  };

  const handleBulkSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const addUnits = Math.max(1, Math.round(Number(bulkUnits) || 15));
    if (lowStockRows.length === 0) {
      setBulkOpen(false);
      return;
    }
    setBulkBusy(true);
    try {
      await onBulkRestock(
        lowStockRows.map((row) => ({
          productId: row.product.id,
          sku: row.product.sku,
          currentStock: row.onHand,
          addUnits,
          reorderThreshold: row.reorderThreshold,
          reservedQuantity: row.reserved,
          supplierName: row.supplierName,
        })),
        actorUid,
        `Bulk restock (+${addUnits} units to ${lowStockRows.length} low-stock SKUs)`,
      );
      await onRefreshAll();
      onNotify(`Restocked +${addUnits} units across ${lowStockRows.length} low-stock SKUs.`);
      setBulkOpen(false);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Bulk restock failed.', 'error');
    } finally {
      setBulkBusy(false);
    }
  };

  const handleExportCsv = () => {
    const header = [
      'SKU',
      'Product Name',
      'Category',
      'On Hand',
      'Reorder Threshold',
      'Status',
      'Unit Price (AED)',
      'Stock Value (AED)',
      'Supplier',
    ];
    const escapeCell = (val: string | number) => {
      const str = String(val).replace(/"/g, '""');
      return `"${str}"`;
    };
    const lines = [
      header.join(','),
      ...filteredRows.map((r) =>
        [
          escapeCell(r.product.sku),
          escapeCell(r.product.name),
          escapeCell(r.primaryCategoryName),
          r.onHand,
          r.reorderThreshold,
          escapeCell(
            r.health === 'out' ? 'Out of Stock' : r.health === 'low' ? 'Low Stock' : 'Healthy',
          ),
          Number(r.product.price || 0).toFixed(2),
          r.retailValue.toFixed(2),
          escapeCell(r.supplierName),
        ].join(','),
      ),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `petdrop-inventory-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    onNotify(`Exported ${filteredRows.length} inventory SKUs to CSV.`);
  };

  const modalPreview = computeModalTargetStock();

  return (
    <div className="space-y-6" data-testid="admin-inventory-panel">
      {/* 1. Executive Stock KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 tabular-nums">
        <div className="bg-white border border-[#E5E9E3] rounded-xl p-5 space-y-1.5">
          <div className="flex items-center justify-between text-xs text-[#8A928C]">
            <span>Total Units On Hand</span>
            <Boxes className="w-4 h-4 text-[#285943]" />
          </div>
          <p className="text-2xl font-extrabold text-[#1F4A38]">
            {kpis.totalUnits.toLocaleString()}
          </p>
          <p className="text-xs text-[#8A928C]">Across {kpis.skuCount} active SKUs</p>
        </div>

        <div className="bg-white border border-[#E5E9E3] rounded-xl p-5 space-y-1.5">
          <div className="flex items-center justify-between text-xs text-[#8A928C]">
            <span>Stock Retail Valuation</span>
            <TrendingUp className="w-4 h-4 text-[#E87A24]" />
          </div>
          <p className="text-2xl font-extrabold text-[#303A34]">
            {formatPrice(kpis.totalValue)}
          </p>
          <p className="text-xs text-[#8A928C]">Estimated catalog on-hand value</p>
        </div>

        <div className="bg-white border border-[#E5E9E3] rounded-xl p-5 space-y-1.5">
          <div className="flex items-center justify-between text-xs text-[#8A928C]">
            <span>Reorder Alerts</span>
            <AlertTriangle
              className={`w-4 h-4 ${kpis.alertCount > 0 ? 'text-[#C94A29]' : 'text-[#285943]'}`}
            />
          </div>
          <p
            className={`text-2xl font-extrabold ${
              kpis.alertCount > 0 ? 'text-[#C94A29]' : 'text-[#285943]'
            }`}
          >
            {kpis.alertCount} SKUs
          </p>
          <p className="text-xs text-[#8A928C]">
            {kpis.lowCount} low stock · {kpis.outCount} out of stock
          </p>
        </div>

        <div className="bg-white border border-[#E5E9E3] rounded-xl p-5 space-y-1.5">
          <div className="flex items-center justify-between text-xs text-[#8A928C]">
            <span>Recent Stock Flow</span>
            <PackagePlus className="w-4 h-4 text-[#285943]" />
          </div>
          <div className="flex items-baseline gap-3">
            <span className="text-xl font-extrabold text-[#285943] inline-flex items-center gap-0.5">
              <ArrowUpRight className="w-4 h-4" />+{kpis.incomingUnits}
            </span>
            <span className="text-sm font-bold text-[#C94A29] inline-flex items-center gap-0.5">
              <ArrowDownRight className="w-3.5 h-3.5" />-{kpis.outgoingUnits}
            </span>
          </div>
          <p className="text-xs text-[#8A928C]">
            {movements.length} logged inventory movements
          </p>
        </div>
      </div>

      {/* 2. Primary Analytics Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Category Stock & Valuation Bar Chart */}
        <section className="lg:col-span-7 bg-white border border-[#E5E9E3] rounded-xl p-5 sm:p-6 flex flex-col justify-between gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-[#303A34]">
                Category Stock &amp; Valuation
              </h2>
              <p className="text-xs text-[#8A928C]">
                Compare inventory depth, AED value, or reorder gaps per category
              </p>
            </div>
            <div
              role="group"
              aria-label="Category chart metric"
              className="flex items-center gap-1 p-1 rounded-lg bg-[#F6F3E9] border border-[#E5E9E3]"
            >
              {(
                [
                  { id: 'units', label: 'Units' },
                  { id: 'value', label: 'Value (AED)' },
                  { id: 'threshold_gap', label: 'Shortfall' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setCategoryChartMode(opt.id)}
                  className={`px-2.5 py-1 rounded-md text-xs font-semibold whitespace-nowrap transition-colors ${
                    categoryChartMode === opt.id
                      ? 'bg-[#285943] text-white'
                      : 'text-[#303A34] hover:bg-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="h-64 w-full" data-testid="inventory-category-chart">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={categoryChartData} margin={{ top: 8, right: 8, left: 0, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E9E3" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#556159' }} />
                <YAxis tick={{ fontSize: 11, fill: '#556159' }} />
                <Tooltip
                  contentStyle={{
                    borderRadius: '10px',
                    borderColor: '#E5E9E3',
                    fontSize: '12px',
                  }}
                />
                <Bar
                  dataKey={
                    categoryChartMode === 'units'
                      ? 'units'
                      : categoryChartMode === 'value'
                        ? 'value'
                        : 'thresholdGap'
                  }
                  name={
                    categoryChartMode === 'units'
                      ? 'Units On Hand'
                      : categoryChartMode === 'value'
                        ? 'Retail Value (AED)'
                        : 'Units Below Threshold'
                  }
                  fill={
                    categoryChartMode === 'units'
                      ? '#285943'
                      : categoryChartMode === 'value'
                        ? '#E87A24'
                        : '#C94A29'
                  }
                  radius={[6, 6, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        {/* Stock Health Distribution Donut Chart */}
        <section className="lg:col-span-5 bg-white border border-[#E5E9E3] rounded-xl p-5 sm:p-6 flex flex-col justify-between gap-4">
          <div>
            <h2 className="text-base font-bold text-[#303A34]">Stock Health Breakdown</h2>
            <p className="text-xs text-[#8A928C]">
              Live status relative to each SKU&apos;s reorder threshold
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
            <div className="sm:col-span-6 h-52 w-full" data-testid="inventory-health-chart">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={
                      healthPieData.length > 0
                        ? healthPieData
                        : [{ name: 'No SKUs', value: 1, color: '#E5E9E3' }]
                    }
                    dataKey="value"
                    nameKey="name"
                    innerRadius={48}
                    outerRadius={74}
                    paddingAngle={3}
                  >
                    {(healthPieData.length > 0
                      ? healthPieData
                      : [{ name: 'No SKUs', value: 1, color: '#E5E9E3' }]
                    ).map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </div>

            <div className="sm:col-span-6 space-y-3 tabular-nums text-xs">
              {[
                {
                  label: 'Healthy Stock',
                  count: kpis.healthyCount,
                  color: '#285943',
                  note: 'Above threshold',
                },
                {
                  label: 'Low Stock Alert',
                  count: kpis.lowCount,
                  color: '#E87A24',
                  note: 'At or below threshold',
                },
                {
                  label: 'Out of Stock',
                  count: kpis.outCount,
                  color: '#C94A29',
                  note: '0 units available',
                },
              ].map((row) => {
                const pct = kpis.skuCount > 0 ? Math.round((row.count / kpis.skuCount) * 100) : 0;
                return (
                  <div
                    key={row.label}
                    className="flex items-center justify-between border-b border-[#E5E9E3] pb-2 last:border-b-0 last:pb-0"
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className="w-2.5 h-2.5 rounded-sm shrink-0"
                        style={{ backgroundColor: row.color }}
                      />
                      <div>
                        <p className="font-bold text-[#303A34]">{row.label}</p>
                        <p className="text-[11px] text-[#8A928C]">{row.note}</p>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="font-extrabold text-[#303A34]">{row.count}</p>
                      <p className="text-[11px] text-[#8A928C]">{pct}%</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </div>

      {/* 3. Secondary Analytics Row: Lowest-Stock Coverage + Movement Reasons */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <section className="lg:col-span-7 bg-white border border-[#E5E9E3] rounded-xl p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-[#303A34]">
                Lowest-Coverage SKUs vs. Reorder Threshold
              </h2>
              <p className="text-xs text-[#8A928C]">
                Products closest to needing replenishment (On Hand vs. Threshold)
              </p>
            </div>
          </div>
          <div className="h-60 w-full" data-testid="inventory-coverage-chart">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={skuComparisonData}
                layout="vertical"
                margin={{ top: 4, right: 16, left: 10, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E9E3" horizontal={false} />
                <XAxis type="number" tick={{ fontSize: 11, fill: '#556159' }} />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={126}
                  tick={{ fontSize: 11, fill: '#303A34' }}
                />
                <Tooltip />
                <Bar dataKey="onHand" name="On Hand" fill="#285943" radius={[0, 4, 4, 0]} />
                <Bar
                  dataKey="threshold"
                  name="Reorder Threshold"
                  fill="#F2B96F"
                  radius={[0, 4, 4, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="lg:col-span-5 bg-white border border-[#E5E9E3] rounded-xl p-5 sm:p-6 space-y-4">
          <div>
            <h2 className="text-base font-bold text-[#303A34]">
              Movement Activity by Reason
            </h2>
            <p className="text-xs text-[#8A928C]">
              Units added vs. deducted across logged warehouse actions
            </p>
          </div>
          {movementReasonChartData.length === 0 ? (
            <div className="h-60 flex flex-col items-center justify-center text-center border border-dashed border-[#DCE3DA] rounded-xl p-6 gap-2.5">
              <p className="text-xs text-[#8A928C]">
                No inventory movements logged yet. Adjust any SKU below to record your first audit entry.
              </p>
              {enrichedRows[0] && (
                <button
                  type="button"
                  onClick={() => openAdjustModal(enrichedRows[0])}
                  className="px-3.5 py-2 rounded-lg bg-[#285943] text-white text-xs font-semibold"
                >
                  Log First Adjustment
                </button>
              )}
            </div>
          ) : (
            <div className="h-60 w-full" data-testid="inventory-movements-chart">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={movementReasonChartData} margin={{ top: 8, right: 8, left: 0, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E5E9E3" vertical={false} />
                  <XAxis dataKey="reason" tick={{ fontSize: 10, fill: '#556159' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#556159' }} />
                  <Tooltip />
                  <Bar dataKey="added" name="Units Added" fill="#285943" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="removed" name="Units Deducted" fill="#E87A24" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>
      </div>

      {/* 4. Filter Toolbar, Bulk Actions & Inventory Table */}
      <div className="bg-white border border-[#E5E9E3] rounded-xl overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-[#E5E9E3] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[240px]">
              <div className="relative flex-1 min-w-[210px] max-w-sm">
                <Search className="w-4 h-4 text-[#8A928C] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search SKU, product, supplier, category..."
                  aria-label="Search inventory SKUs"
                  className="w-full pl-9 pr-3 py-2 rounded-lg border border-[#DCE3DA] text-xs text-[#303A34]"
                />
              </div>

              <select
                aria-label="Filter inventory by category"
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="px-3 py-2 rounded-lg border border-[#DCE3DA] bg-white text-xs font-semibold text-[#303A34]"
              >
                <option value="ALL">All Categories</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>

              <select
                aria-label="Sort inventory"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as StockSortKey)}
                className="px-3 py-2 rounded-lg border border-[#DCE3DA] bg-white text-xs font-semibold text-[#303A34]"
              >
                <option value="stock_asc">Lowest Stock First</option>
                <option value="value_desc">Highest Valuation</option>
                <option value="name_asc">Name A–Z</option>
                <option value="sku_asc">SKU A–Z</option>
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {lowStockRows.length > 0 && (
                <button
                  type="button"
                  onClick={() => setBulkOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#E87A24] hover:bg-[#d56c1b] text-white text-xs font-bold whitespace-nowrap cursor-pointer"
                >
                  <PackagePlus className="w-3.5 h-3.5" />
                  Restock Low Stock ({lowStockRows.length})
                </button>
              )}
              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#DCE3DA] bg-white hover:bg-[#F6F3E9] text-xs font-semibold text-[#303A34] whitespace-nowrap cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Export CSV
              </button>
            </div>
          </div>

          <div
            role="group"
            aria-label="Filter by stock health"
            className="flex flex-wrap items-center gap-1.5"
          >
            {(
              [
                { id: 'all', label: `All SKUs (${kpis.skuCount})` },
                { id: 'healthy', label: `Healthy (${kpis.healthyCount})` },
                { id: 'low', label: `Low Stock (${kpis.lowCount})` },
                { id: 'out', label: `Out of Stock (${kpis.outCount})` },
              ] as const
            ).map((btn) => (
              <button
                key={btn.id}
                type="button"
                onClick={() => setHealthFilter(btn.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  healthFilter === btn.id
                    ? 'bg-[#285943] text-white'
                    : 'bg-[#F6F3E9] text-[#303A34] hover:bg-[#EEF4ED]'
                }`}
              >
                {btn.label}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table data-testid="inventory-stock-table" className="w-full text-sm text-left">
            <thead className="bg-[#EEF4ED] text-xs text-[#285943]">
              <tr>
                <th className="px-4 py-3">Product &amp; SKU</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">On Hand / Coverage</th>
                <th className="px-4 py-3 text-right">Threshold</th>
                <th className="px-4 py-3 text-right">Retail Value</th>
                <th className="px-4 py-3">Supplier</th>
                <th className="px-4 py-3 text-right">Stock Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E9E3] tabular-nums">
              {filteredRows.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-xs text-[#8A928C]">
                    No inventory items match the selected filters.
                  </td>
                </tr>
              ) : (
                filteredRows.map((row) => {
                  const pct = Math.min(
                    100,
                    Math.round((row.onHand / Math.max(row.reorderThreshold * 2, 20)) * 100),
                  );
                  const barColor =
                    row.health === 'out'
                      ? '#C94A29'
                      : row.health === 'low'
                        ? '#E87A24'
                        : '#285943';
                  const isBusy = busyProductId === row.product.id;

                  return (
                    <tr key={row.product.id} className="hover:bg-[#F6F3E9]/45">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3 min-w-[200px]">
                          <div className="w-10 h-10 rounded-lg overflow-hidden border border-[#E5E9E3] bg-[#F6F3E9] shrink-0">
                            <SafeImage
                              src={row.product.images?.[0]}
                              alt={row.product.name}
                              className="w-full h-full object-cover"
                            />
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-[#303A34] truncate max-w-[240px]">
                              {row.product.name}
                            </p>
                            <p className="text-[11px] text-[#8A928C]">
                              <span className="font-mono">{row.product.sku}</span> ·{' '}
                              {row.primaryCategoryName}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="px-4 py-3 text-xs font-bold whitespace-nowrap">
                        {row.health === 'out' ? (
                          <span className="text-[#C94A29] inline-flex items-center gap-1">
                            <AlertTriangle className="w-3.5 h-3.5" />
                            Out of Stock
                          </span>
                        ) : row.health === 'low' ? (
                          <span className="text-[#E87A24] inline-flex items-center gap-1">
                            <AlertTriangle className="w-3.5 h-3.5" />
                            Low Stock
                          </span>
                        ) : (
                          <span className="text-[#285943] inline-flex items-center gap-1">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Healthy
                          </span>
                        )}
                      </td>

                      <td className="px-4 py-3 min-w-[140px]">
                        <div className="flex items-baseline justify-between text-xs mb-1">
                          <span className="font-extrabold text-[#303A34]">{row.onHand} units</span>
                          {row.reserved > 0 && (
                            <span className="text-[10px] text-[#8A928C]">
                              {row.reserved} reserved
                            </span>
                          )}
                        </div>
                        <div className="w-full h-1.5 rounded-full bg-[#EEF4ED] overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all"
                            style={{ width: `${pct}%`, backgroundColor: barColor }}
                          />
                        </div>
                      </td>

                      <td className="px-4 py-3 text-right text-xs font-semibold text-[#556159]">
                        {row.reorderThreshold}
                      </td>

                      <td className="px-4 py-3 text-right text-xs font-bold text-[#303A34] whitespace-nowrap">
                        {formatPrice(row.retailValue)}
                      </td>

                      <td className="px-4 py-3 text-xs text-[#556159] max-w-[170px] truncate">
                        {row.supplierName}
                      </td>

                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={isBusy || row.onHand <= 0}
                            onClick={() => void handleQuickAdjust(row, -1)}
                            aria-label={`Remove 1 unit from ${row.product.sku}`}
                            className="px-2 py-1 rounded-md border border-[#DCE3DA] text-xs font-bold text-[#303A34] hover:bg-[#F6F3E9] disabled:opacity-40"
                          >
                            -1
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleQuickAdjust(row, 1)}
                            aria-label={`Add 1 unit to ${row.product.sku}`}
                            className="px-2 py-1 rounded-md border border-[#DCE3DA] text-xs font-bold text-[#285943] hover:bg-[#EEF4ED] disabled:opacity-40"
                          >
                            +1
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleQuickAdjust(row, 10)}
                            aria-label={`Add 10 units to ${row.product.sku}`}
                            className="px-2.5 py-1 rounded-md bg-[#EEF4ED] text-[#285943] text-xs font-bold hover:bg-[#dce9d9] disabled:opacity-40"
                          >
                            +10
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => openAdjustModal(row)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[#285943] text-[#285943] text-xs font-semibold hover:bg-[#EEF4ED] whitespace-nowrap"
                          >
                            <SlidersHorizontal className="w-3 h-3" />
                            Adjust
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* 5. Recent Stock Movements Ledger */}
      <div className="bg-white border border-[#E5E9E3] rounded-xl overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-[#E5E9E3] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-[#303A34]">
              Stock Movement Audit Ledger
            </h3>
            <p className="text-xs text-[#8A928C]">
              Every restock, order reservation, damaged write-off, and manual adjustment
            </p>
          </div>
          <select
            aria-label="Filter stock movements by reason"
            value={movementFilter}
            onChange={(e) =>
              setMovementFilter(e.target.value as 'ALL' | InventoryMovement['reason'])
            }
            className="px-3 py-1.5 rounded-lg border border-[#DCE3DA] bg-white text-xs font-semibold text-[#303A34]"
          >
            <option value="ALL">All Reasons ({movements.length})</option>
            <option value="restock">Restock</option>
            <option value="manual_adjustment">Manual Adjustment</option>
            <option value="order_reservation">Order Reservation</option>
            <option value="order_fulfillment">Order Fulfillment</option>
            <option value="cancellation_release">Cancellation Release</option>
            <option value="damaged">Damaged / Write-Off</option>
          </select>
        </div>

        {filteredMovements.length === 0 ? (
          <div className="p-6 text-xs text-[#8A928C]">
            No inventory movements recorded for this filter yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left tabular-nums">
              <thead className="bg-[#F6F3E9] text-[#556159]">
                <tr>
                  <th className="px-4 py-2.5">Date</th>
                  <th className="px-4 py-2.5">SKU</th>
                  <th className="px-4 py-2.5">Reason</th>
                  <th className="px-4 py-2.5 text-right">Delta</th>
                  <th className="px-4 py-2.5">Note</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E9E3]">
                {filteredMovements.slice(0, 20).map((m) => (
                  <tr key={m.id}>
                    <td className="px-4 py-2.5 text-[#8A928C] whitespace-nowrap">
                      {formatMovementTime(m.created_at)}
                    </td>
                    <td className="px-4 py-2.5 font-mono font-bold text-[#303A34]">{m.sku}</td>
                    <td className="px-4 py-2.5 font-semibold text-[#303A34]">
                      {formatReasonLabel(m.reason)}
                    </td>
                    <td
                      className={`px-4 py-2.5 text-right font-extrabold ${
                        Number(m.delta) >= 0 ? 'text-[#285943]' : 'text-[#C94A29]'
                      }`}
                    >
                      {Number(m.delta) > 0 ? `+${m.delta}` : m.delta}
                    </td>
                    <td className="px-4 py-2.5 text-[#303A34]/85">{m.note || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Stock Adjustment Modal */}
      {modalRow && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="inventory-adjust-title"
            className="bg-white border border-[#E5E9E3] rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3 border-b border-[#E5E9E3] pb-3">
              <div>
                <h2 id="inventory-adjust-title" className="text-base font-extrabold text-[#303A34]">
                  Adjust Stock &amp; Threshold
                </h2>
                <p className="text-xs text-[#8A928C] mt-0.5">
                  {modalRow.product.name} · <span className="font-mono">{modalRow.product.sku}</span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalRow(null)}
                aria-label="Close stock adjustment modal"
                className="p-1.5 rounded-lg border border-[#E5E9E3] text-[#8A928C] hover:text-[#303A34]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveModal} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-[#303A34] mb-1.5">
                  Adjustment Type
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      { id: 'restock', label: 'Restock (+)' },
                      { id: 'set_exact', label: 'Set Exact Count' },
                      { id: 'damaged', label: 'Damaged / Write-Off (-)' },
                      { id: 'order_fulfillment', label: 'Fulfillment Deduction (-)' },
                    ] as const
                  ).map((mode) => (
                    <button
                      key={mode.id}
                      type="button"
                      onClick={() => setAdjustMode(mode.id)}
                      className={`px-3 py-2 rounded-lg text-xs font-semibold border transition-colors ${
                        adjustMode === mode.id
                          ? 'bg-[#285943] text-white border-[#285943]'
                          : 'bg-white text-[#303A34] border-[#DCE3DA] hover:bg-[#F6F3E9]'
                      }`}
                    >
                      {mode.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="modal-adjust-qty"
                    className="block text-xs font-bold text-[#303A34] mb-1"
                  >
                    {adjustMode === 'set_exact' ? 'New Total On Hand' : 'Quantity (Units)'}
                  </label>
                  <input
                    id="modal-adjust-qty"
                    type="number"
                    min={0}
                    value={adjustAmount}
                    onChange={(e) => setAdjustAmount(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-[#DCE3DA] text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label
                    htmlFor="modal-reorder-threshold"
                    className="block text-xs font-bold text-[#303A34] mb-1"
                  >
                    Low-Stock Alert Threshold
                  </label>
                  <input
                    id="modal-reorder-threshold"
                    type="number"
                    min={0}
                    value={modalThreshold}
                    onChange={(e) => setModalThreshold(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-[#DCE3DA] text-sm tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="modal-supplier-name"
                  className="block text-xs font-bold text-[#303A34] mb-1"
                >
                  Supplier Name
                </label>
                <input
                  id="modal-supplier-name"
                  type="text"
                  maxLength={120}
                  value={modalSupplier}
                  onChange={(e) => setModalSupplier(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[#DCE3DA] text-sm"
                />
              </div>

              <div>
                <label
                  htmlFor="modal-adjust-note"
                  className="block text-xs font-bold text-[#303A34] mb-1"
                >
                  Audit Note
                </label>
                <input
                  id="modal-adjust-note"
                  type="text"
                  maxLength={300}
                  value={modalNote}
                  onChange={(e) => setModalNote(e.target.value)}
                  placeholder="Optional warehouse batch or supplier invoice note"
                  className="w-full px-3 py-2 rounded-lg border border-[#DCE3DA] text-sm"
                />
              </div>

              <div className="rounded-xl bg-[#F6F3E9] border border-[#E5E9E3] px-4 py-3 flex items-center justify-between text-xs tabular-nums">
                <span className="text-[#556159]">Stock Preview</span>
                <span className="font-extrabold text-[#1F4A38]">
                  {modalRow.onHand} → {modalPreview.nextStock} units (
                  {modalPreview.delta >= 0 ? `+${modalPreview.delta}` : modalPreview.delta})
                </span>
              </div>

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setModalRow(null)}
                  className="px-4 py-2 rounded-lg border border-[#E5E9E3] text-xs font-semibold text-[#303A34]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingModal}
                  className="px-5 py-2 rounded-lg bg-[#285943] hover:bg-[#1E4433] text-white text-xs font-bold disabled:opacity-50"
                >
                  {savingModal ? 'Saving...' : 'Save Stock Update'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Bulk Low-Stock Restock Modal */}
      {bulkOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="bulk-restock-title"
            className="bg-white border border-[#E5E9E3] rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="bulk-restock-title" className="text-base font-extrabold text-[#303A34]">
                  Restock All Low-Stock SKUs
                </h2>
                <p className="text-xs text-[#8A928C] mt-0.5">
                  Adds units to {lowStockRows.length} items currently at or below threshold.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBulkOpen(false)}
                aria-label="Close bulk restock modal"
                className="p-1.5 rounded-lg border border-[#E5E9E3] text-[#8A928C]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleBulkSubmit} className="space-y-4">
              <div>
                <label
                  htmlFor="bulk-restock-units"
                  className="block text-xs font-bold text-[#303A34] mb-1"
                >
                  Units to Add per Low-Stock SKU
                </label>
                <input
                  id="bulk-restock-units"
                  type="number"
                  min={1}
                  max={500}
                  value={bulkUnits}
                  onChange={(e) => setBulkUnits(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[#DCE3DA] text-sm tabular-nums"
                />
              </div>

              <div className="max-h-36 overflow-y-auto rounded-xl border border-[#E5E9E3] bg-[#F6F3E9]/60 p-3 space-y-1 text-xs">
                {lowStockRows.slice(0, 12).map((r) => (
                  <div key={r.product.id} className="flex justify-between gap-2 tabular-nums">
                    <span className="truncate font-semibold text-[#303A34]">
                      {r.product.sku} · {r.product.name}
                    </span>
                    <span className="shrink-0 text-[#C94A29] font-bold">{r.onHand} left</span>
                  </div>
                ))}
                {lowStockRows.length > 12 && (
                  <p className="text-[11px] text-[#8A928C]">
                    +{lowStockRows.length - 12} more items
                  </p>
                )}
              </div>

              <div className="flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setBulkOpen(false)}
                  className="px-4 py-2 rounded-lg border border-[#E5E9E3] text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={bulkBusy}
                  className="px-5 py-2 rounded-lg bg-[#E87A24] hover:bg-[#d56c1b] text-white text-xs font-bold disabled:opacity-50"
                >
                  {bulkBusy ? 'Restocking...' : `Apply +${Math.max(1, Number(bulkUnits) || 15)} Units`}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
