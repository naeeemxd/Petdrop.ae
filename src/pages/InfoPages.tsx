import { Link } from 'react-router-dom';
import { ShieldCheck, Stethoscope, ThermometerSnowflake } from 'lucide-react';
import { SafeImage } from '../components/common/SafeImage';
import { HERO_MEDIA } from '../data/seedCatalog';

export function PetCarePage() {
  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-12">
      <div className="bg-white border border-[#E5E9E3] rounded-2xl overflow-hidden grid grid-cols-1 lg:grid-cols-12">
        <div className="lg:col-span-6 p-8 sm:p-12 flex flex-col justify-center gap-4">
          <p className="text-xs font-semibold text-[#285943]">PetDrop Clinical Standards</p>
          <h1 className="text-3xl font-extrabold text-[#303A34]">
            Authentic Wellness & Prescription Governance
          </h1>
          <p className="text-sm sm:text-base text-[#303A34]/80 leading-relaxed">
            Every nutritional formula, supplement, and healthcare product on PetDrop is sourced exclusively from authorized UAE and international manufacturers and stored in temperature-regulated facilities.
          </p>
          <div className="pt-2">
            <Link
              to="/shop?type=supplement"
              className="inline-flex px-5 py-2.5 rounded-lg bg-[#285943] text-white text-sm font-semibold hover:bg-[#1E4433]"
            >
              Browse Wellness Products
            </Link>
          </div>
        </div>
        <div className="lg:col-span-6 min-h-[260px] bg-[#EEF4ED]">
          <SafeImage src={HERO_MEDIA.promoVet} alt="Veterinary care consultation" />
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="bg-white border border-[#E5E9E3] rounded-xl p-6 space-y-2">
          <ThermometerSnowflake className="w-6 h-6 text-[#285943]" />
          <h2 className="text-base font-bold">UAE Climate-Controlled Handling</h2>
          <p className="text-sm text-[#303A34]/75">
            Probiotics, omega oils, and medicines are stored below 25°C and dispatched in insulated vehicles.
          </p>
        </div>
        <div className="bg-white border border-[#E5E9E3] rounded-xl p-6 space-y-2">
          <ShieldCheck className="w-6 h-6 text-[#285943]" />
          <h2 className="text-base font-bold">Manual Prescription Verification</h2>
          <p className="text-sm text-[#303A34]/75">
            Prescription documents are encrypted in private storage and reviewed individually by authorized staff—never auto-approved.
          </p>
        </div>
        <div className="bg-white border border-[#E5E9E3] rounded-xl p-6 space-y-2">
          <Stethoscope className="w-6 h-6 text-[#285943]" />
          <h2 className="text-base font-bold">Veterinary Advisory Notice</h2>
          <p className="text-sm text-[#303A34]/75">
            PetDrop provides product information supplied by manufacturers and does not replace consultation with a licensed veterinarian.
          </p>
        </div>
      </div>
    </div>
  );
}

export function PrivacyTermsPage() {
  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-8">
      <div className="bg-white border border-[#E5E9E3] rounded-2xl p-8 space-y-6">
        <h1 className="text-3xl font-bold text-[#303A34]">Privacy, Security & UAE Terms</h1>
        <section className="space-y-2">
          <h2 className="text-lg font-bold text-[#285943]">1. Customer & Prescription Privacy</h2>
          <p className="text-sm text-[#303A34]/80 leading-relaxed">
            Account profiles, UAE delivery addresses, order histories, and uploaded veterinary prescriptions are isolated per authenticated account. Prescription files are stored outside public web directories and served strictly via short-lived signed URLs to the owner and authorized staff.
          </p>
        </section>
        <section className="space-y-2">
          <h2 className="text-lg font-bold text-[#285943]">2. UAE Pricing & 5% VAT</h2>
          <p className="text-sm text-[#303A34]/80 leading-relaxed">
            All prices on petdrop.ae are displayed in UAE Dirhams (AED) unless configured otherwise by store administration. Applicable UAE Value Added Tax (5% default) and delivery charges are itemized on checkout summaries and invoices.
          </p>
        </section>
        <section className="space-y-2">
          <h2 className="text-lg font-bold text-[#285943]">3. Restricted Veterinary Medicines</h2>
          <p className="text-sm text-[#303A34]/80 leading-relaxed">
            Restricted veterinary medicine sales remain gated until applicable UAE federal and emirate licensing approvals (such as MOCCAE and municipal health authorities) are confirmed by the store operator.
          </p>
        </section>
      </div>
    </div>
  );
}
