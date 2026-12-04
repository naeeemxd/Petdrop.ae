import { useEffect, useState } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import { Check, Eye, FileText, ImageOff, RefreshCw, X } from 'lucide-react';
import { db } from '../../firebase/client';
import { getPrescriptionSignedUrl } from '../../services/apiClient';
import type { Prescription, PrescriptionStatus } from '../../types/petdrop';

interface AdminPrescriptionsQueueProps {
  prescriptions: Prescription[];
  reviewerUid: string;
  onReview: (
    rxId: string,
    status: Exclude<PrescriptionStatus, 'Not Required'>,
    notes: string,
    reviewerUid: string,
  ) => Promise<void>;
  onRefresh: () => void;
  pushToast: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

export function AdminPrescriptionsQueue({
  prescriptions,
  reviewerUid,
  onReview,
  onRefresh,
  pushToast,
}: AdminPrescriptionsQueueProps) {
  const [signedUrls, setSignedUrls] = useState<Record<string, string>>({});
  const [failedIds, setFailedIds] = useState<Record<string, string>>({});
  const [loadingIds, setLoadingIds] = useState<Record<string, boolean>>({});
  const [inspectingRx, setInspectingRx] = useState<Prescription | null>(null);
  const [reviewNotes, setReviewNotes] = useState('');
  const [submittingId, setSubmittingId] = useState<string | null>(null);

  const loadSignedPreview = async (rxId: string, force = false) => {
    if (!force && (signedUrls[rxId] || loadingIds[rxId] || failedIds[rxId])) return;
    setLoadingIds((prev) => ({ ...prev, [rxId]: true }));
    if (force) {
      setFailedIds((prev) => {
        const next = { ...prev };
        delete next[rxId];
        return next;
      });
    }
    try {
      try {
        const url = await getPrescriptionSignedUrl(rxId);
        setSignedUrls((prev) => ({ ...prev, [rxId]: url }));
        return;
      } catch (apiErr) {
        const snap = await getDoc(doc(db, 'prescription_files', rxId));
        if (snap.exists()) {
          const data = snap.data() as { file_mime?: string; content_base64?: string };
          if (data.content_base64 && data.file_mime) {
            setSignedUrls((prev) => ({
              ...prev,
              [rxId]: `data:${data.file_mime};base64,${data.content_base64}`,
            }));
            return;
          }
        }
        throw apiErr;
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Preview unavailable';
      setFailedIds((prev) => ({ ...prev, [rxId]: message }));
    } finally {
      setLoadingIds((prev) => ({ ...prev, [rxId]: false }));
    }
  };

  useEffect(() => {
    for (const rx of prescriptions) {
      if (!signedUrls[rx.id] && !failedIds[rx.id] && !loadingIds[rx.id]) {
        void loadSignedPreview(rx.id);
      }
    }
  }, [prescriptions]);

  const handleDecision = async (
    rx: Prescription,
    status: 'Approved' | 'Rejected',
    notes?: string,
  ) => {
    setSubmittingId(rx.id);
    try {
      const defaultNote =
        status === 'Approved'
          ? 'Manually verified by authorized staff.'
          : 'Unclear or expired veterinary prescription.';
      await onReview(rx.id, status, notes?.trim() || defaultNote, reviewerUid);
      pushToast(status === 'Approved' ? 'Prescription approved.' : 'Prescription rejected.', status === 'Approved' ? 'success' : 'info');
      setInspectingRx(null);
      setReviewNotes('');
      onRefresh();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to update prescription.', 'error');
    } finally {
      setSubmittingId(null);
    }
  };

  if (prescriptions.length === 0) {
    return (
      <div className="space-y-4">
        <h2 className="text-lg font-bold">Veterinary Prescription Review Queue</h2>
        <div className="bg-white border border-[#E5E9E3] rounded-xl p-8 text-sm text-[#8A928C]">
          No prescriptions awaiting review.
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-bold">Veterinary Prescription Review Queue</h2>
        <button
          type="button"
          onClick={onRefresh}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E5E9E3] bg-white text-xs font-semibold text-[#303A34] hover:bg-[#EEF4ED]"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Refresh Queue
        </button>
      </div>

      <div className="space-y-3">
        {prescriptions.map((rx) => {
          const previewUrl = signedUrls[rx.id];
          const isPdf = rx.file_mime === 'application/pdf' || rx.file_name.toLowerCase().endsWith('.pdf');
          const loadError = failedIds[rx.id];
          const isLoading = loadingIds[rx.id];

          return (
            <div
              key={rx.id}
              className="bg-white border border-[#E5E9E3] rounded-xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="flex items-start gap-4 min-w-0">
                {/* Inline Prescription Thumbnail Preview */}
                <button
                  type="button"
                  onClick={() => {
                    setReviewNotes(rx.review_notes || '');
                    setInspectingRx(rx);
                    if (!previewUrl) void loadSignedPreview(rx.id, true);
                  }}
                  aria-label={`Inspect prescription image for ${rx.pet_name}`}
                  className="relative w-24 h-20 sm:w-28 sm:h-20 rounded-lg border border-[#E5E9E3] bg-[#F6F3E9] overflow-hidden shrink-0 flex items-center justify-center group hover:border-[#285943] transition-colors"
                >
                  {isPdf ? (
                    <div className="flex flex-col items-center gap-1 text-[#285943] px-2">
                      <FileText className="w-6 h-6" />
                      <span className="text-[10px] font-bold">PDF Doc</span>
                    </div>
                  ) : previewUrl ? (
                    <img
                      src={previewUrl}
                      alt={`Prescription for ${rx.pet_name}`}
                      onError={() =>
                        setFailedIds((prev) => ({
                          ...prev,
                          [rx.id]: 'Image preview expired or missing.',
                        }))
                      }
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                    />
                  ) : isLoading ? (
                    <span className="text-[11px] text-[#8A928C] px-2 text-center">Loading...</span>
                  ) : (
                    <div className="flex flex-col items-center gap-1 text-[#8A928C] px-2 text-center">
                      <ImageOff className="w-4 h-4" />
                      <span className="text-[10px] leading-tight">
                        {loadError ? 'File missing' : 'No preview'}
                      </span>
                    </div>
                  )}
                </button>

                <div className="space-y-1 min-w-0">
                  <p className="text-sm font-bold text-[#303A34] truncate">
                    {rx.pet_name} ({rx.pet_species}) · {rx.file_name}
                  </p>
                  {rx.product_name && (
                    <p className="text-xs font-semibold text-[#285943]">
                      Medicine: {rx.product_name}
                    </p>
                  )}
                  <p className="text-xs text-[#8A928C]">
                    Status:{' '}
                    <strong
                      className={
                        rx.status === 'Approved'
                          ? 'text-[#285943]'
                          : rx.status === 'Rejected'
                            ? 'text-red-600'
                            : 'text-[#B45309]'
                      }
                    >
                      {rx.status}
                    </strong>
                    {rx.clinic_name ? ` · Clinic: ${rx.clinic_name}` : ''}
                  </p>
                  <p className="text-[11px] text-[#8A928C] truncate">User ID: {rx.user_id}</p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setReviewNotes(rx.review_notes || '');
                    setInspectingRx(rx);
                    if (!previewUrl) void loadSignedPreview(rx.id, true);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E5E9E3] text-xs font-semibold text-[#303A34] hover:bg-[#EEF4ED]"
                >
                  <Eye className="w-3.5 h-3.5" />
                  View Image
                </button>
                <button
                  type="button"
                  disabled={rx.status === 'Approved' || submittingId === rx.id}
                  onClick={() => void handleDecision(rx, 'Approved')}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#285943] text-white text-xs font-semibold hover:bg-[#1E4433] disabled:bg-[#D4E2D9] disabled:text-[#738C7E] disabled:cursor-not-allowed"
                >
                  <Check className="w-3.5 h-3.5" />
                  {rx.status === 'Approved' ? 'Approved ✓' : 'Approve'}
                </button>
                <button
                  type="button"
                  disabled={submittingId === rx.id}
                  onClick={() => void handleDecision(rx, 'Rejected')}
                  className="px-3 py-1.5 rounded-lg border border-red-200 text-red-700 text-xs font-semibold hover:bg-red-50 disabled:opacity-50"
                >
                  Reject
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Full-Size Prescription Inspection Modal */}
      {inspectingRx && (
        <div
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setInspectingRx(null)}
        >
          <div
            className="bg-white rounded-2xl border border-[#E5E9E3] max-w-3xl w-full max-h-[90vh] flex flex-col overflow-hidden shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-[#E5E9E3] flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h3 className="text-base font-bold text-[#303A34] truncate">
                  Verify Prescription — {inspectingRx.pet_name} ({inspectingRx.pet_species})
                </h3>
                <p className="text-xs text-[#8A928C] truncate">
                  {inspectingRx.product_name ? `${inspectingRx.product_name} · ` : ''}
                  {inspectingRx.file_name}
                  {inspectingRx.clinic_name ? ` · Clinic: ${inspectingRx.clinic_name}` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInspectingRx(null)}
                aria-label="Close prescription viewer"
                className="p-2 rounded-lg text-[#8A928C] hover:text-[#303A34] hover:bg-[#EEF4ED]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 bg-[#F6F3E9]/60 flex items-center justify-center min-h-[280px]">
              {loadingIds[inspectingRx.id] ? (
                <p className="text-sm text-[#8A928C]">Loading prescription document...</p>
              ) : signedUrls[inspectingRx.id] ? (
                inspectingRx.file_mime === 'application/pdf' ||
                inspectingRx.file_name.toLowerCase().endsWith('.pdf') ? (
                  <iframe
                    src={signedUrls[inspectingRx.id]}
                    title={`Prescription PDF for ${inspectingRx.pet_name}`}
                    className="w-full h-[55vh] rounded-xl border border-[#E5E9E3] bg-white"
                  />
                ) : (
                  <img
                    src={signedUrls[inspectingRx.id]}
                    alt={`Full prescription for ${inspectingRx.pet_name}`}
                    className="max-h-[58vh] w-auto max-w-full object-contain rounded-xl border border-[#E5E9E3] bg-white"
                  />
                )
              ) : (
                <div className="text-center space-y-2 max-w-md">
                  <ImageOff className="w-8 h-8 text-[#8A928C] mx-auto" />
                  <p className="text-sm font-semibold text-[#303A34]">
                    {failedIds[inspectingRx.id] || 'Unable to load prescription image.'}
                  </p>
                  <p className="text-xs text-[#8A928C]">
                    If this prescription was uploaded before persistent storage was enabled or on an older container, ask the customer to re-upload the image.
                  </p>
                  <button
                    type="button"
                    onClick={() => void loadSignedPreview(inspectingRx.id, true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E5E9E3] bg-white text-xs font-semibold text-[#285943]"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Retry Loading Image
                  </button>
                </div>
              )}
            </div>

            <div className="px-5 py-4 border-t border-[#E5E9E3] bg-white space-y-3">
              <div className="flex flex-col sm:flex-row gap-2.5">
                <input
                  type="text"
                  value={reviewNotes}
                  onChange={(e) => setReviewNotes(e.target.value)}
                  placeholder="Optional staff verification note (shown to customer if rejected)"
                  className="flex-1 px-3 py-2 rounded-lg border border-[#E5E9E3] text-xs"
                />
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={inspectingRx.status === 'Approved' || submittingId === inspectingRx.id}
                    onClick={() => void handleDecision(inspectingRx, 'Approved', reviewNotes)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#285943] text-white text-xs font-semibold hover:bg-[#1E4433] disabled:bg-[#D4E2D9] disabled:text-[#738C7E] disabled:cursor-not-allowed"
                  >
                    <Check className="w-3.5 h-3.5" />
                    {inspectingRx.status === 'Approved' ? 'Approved ✓' : 'Approve Rx'}
                  </button>
                  <button
                    type="button"
                    disabled={submittingId === inspectingRx.id}
                    onClick={() => void handleDecision(inspectingRx, 'Rejected', reviewNotes)}
                    className="px-4 py-2 rounded-lg border border-red-200 text-red-700 text-xs font-semibold hover:bg-red-50"
                  >
                    Reject Rx
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
