import { ShieldAlert, X } from 'lucide-react';
import { ALCOHOL_HEALTH_WARNING } from '../data/spiritConfig';

interface LegalAgeGateModalProps {
  open: boolean;
  itemName?: string;
  onConfirm: () => void;
  onCancel: () => void;
}

export default function LegalAgeGateModal({
  open,
  itemName = 'Spirit of Your Choice',
  onConfirm,
  onCancel,
}: LegalAgeGateModalProps) {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="legal-age-modal-title"
      data-testid="legal-age-modal"
      className="fixed inset-0 z-[80] flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
    >
      <div className="soda-modal-surface w-full max-w-md rounded-3xl border border-[#cf9e61]/35 p-6 text-white shadow-2xl space-y-4">
        <div className="flex items-start justify-between gap-3 border-b border-white/10 pb-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#d0a473]/18 border border-[#d0a473]/40 text-[#e8be84] shrink-0">
              <ShieldAlert className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <p className="nocturne-kicker text-[10px] leading-none">Age Verification</p>
              <h2
                id="legal-age-modal-title"
                className="font-archivo text-lg font-extrabold uppercase tracking-tight mt-1"
              >
                Legal Drinking Age
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={onCancel}
            aria-label="Cancel age verification"
            className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 hover:bg-white/20 text-white cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <p className="text-sm text-white/85 leading-relaxed">
          Please confirm you are of legal drinking age before adding{' '}
          <span className="font-semibold text-[#f3cfa5]">{itemName}</span> to your order.
        </p>

        <p
          data-testid="legal-age-health-warning"
          className="rounded-xl bg-amber-500/10 border border-amber-400/25 px-3.5 py-2.5 text-xs text-amber-100/90"
        >
          {ALCOHOL_HEALTH_WARNING}
        </p>

        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 pt-2">
          <button
            type="button"
            data-testid="legal-age-cancel-btn"
            onClick={onCancel}
            className="min-h-[44px] rounded-full border border-white/18 bg-white/8 hover:bg-white/16 px-5 py-2 text-xs font-semibold text-white cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e8be84]"
          >
            Cancel
          </button>
          <button
            type="button"
            data-testid="legal-age-confirm-btn"
            onClick={onConfirm}
            className="nocturne-btn-fill min-h-[44px] rounded-full px-5 py-2 text-xs font-bold cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            I am of legal drinking age
          </button>
        </div>
      </div>
    </div>
  );
}
