import { ArrowUpRight, ChefHat, UtensilsCrossed } from 'lucide-react';
import { motion } from 'motion/react';

interface RolePickerProps {
  unreadCount: number;
  activeOrders: number;
  onSelectCustomer: () => void;
  onSelectRestaurant: () => void;
}

export default function RolePicker({
  unreadCount,
  activeOrders,
  onSelectCustomer,
  onSelectRestaurant,
}: RolePickerProps) {
  return (
    <div className="mx-auto max-w-4xl px-4 sm:px-6 pt-6 pb-12">
      <div className="text-center mb-10">
        <div className="inline-flex items-center gap-2.5 mb-3">
          <span aria-hidden="true" className="w-6 h-px bg-[#cf9e61]/70" />
          <span className="nocturne-kicker text-[11px] leading-none">
            Walk-In Dine-In Service
          </span>
          <span aria-hidden="true" className="w-6 h-px bg-[#cf9e61]/70" />
        </div>
        <h1 className="font-archivo text-[clamp(2.1rem,5vw,3.4rem)] font-black uppercase tracking-[-0.015em] leading-[0.95] text-white">
          Order at Table
        </h1>
        <p className="mt-3 text-sm sm:text-base text-white/80 max-w-xl mx-auto">
          No reservations, no app download, no login. Choose whether you are dining with us or running the room.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5 sm:gap-6">
        <motion.button
          type="button"
          data-testid="role-customer-btn"
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3 }}
          onClick={onSelectCustomer}
          className="group soda-modal-surface rounded-3xl p-6 sm:p-8 text-left flex flex-col justify-between min-h-[240px] border border-[#cf9e61]/30 hover:border-[#d0a473] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#d0a473]"
        >
          <div>
            <div className="flex items-center justify-between">
              <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-[#d0a473] text-[#15100a]">
                <UtensilsCrossed className="w-6 h-6" aria-hidden="true" />
              </span>
              <ArrowUpRight
                className="w-5 h-5 text-[#e8be84] transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 motion-reduce:transform-none"
                aria-hidden="true"
              />
            </div>
            <h2 className="mt-6 font-editorial text-3xl font-semibold text-white">
              I&apos;m a Guest
            </h2>
            <p className="mt-2 text-sm text-white/75 leading-relaxed">
              Pick your table, browse craft drinks and dum biryani, add notes, and track your order live from kitchen to seat.
            </p>
          </div>
          <div className="mt-6 pt-4 border-t border-white/10 text-xs font-bold uppercase tracking-[0.14em] text-[#e8be84]">
            Start Ordering →
          </div>
        </motion.button>

        <motion.button
          type="button"
          data-testid="role-restaurant-btn"
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, delay: 0.06 }}
          onClick={onSelectRestaurant}
          className="group soda-modal-surface rounded-3xl p-6 sm:p-8 text-left flex flex-col justify-between min-h-[240px] border border-[#cf9e61]/30 hover:border-[#d0a473] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#d0a473]"
        >
          <div>
            <div className="flex items-center justify-between">
              <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-white/12 text-[#e8be84] border border-[#cf9e61]/40">
                <ChefHat className="w-6 h-6" aria-hidden="true" />
              </span>
              <div className="flex items-center gap-2">
                {unreadCount > 0 && (
                  <span className="rounded-full bg-[#d0a473] px-2.5 py-0.5 text-[11px] font-extrabold text-[#15100a] tabular-nums">
                    {unreadCount} new
                  </span>
                )}
                <ArrowUpRight
                  className="w-5 h-5 text-[#e8be84] transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 motion-reduce:transform-none"
                  aria-hidden="true"
                />
              </div>
            </div>
            <h2 className="mt-6 font-editorial text-3xl font-semibold text-white">
              Restaurant Staff
            </h2>
            <p className="mt-2 text-sm text-white/75 leading-relaxed">
              Live floor plan with table alerts, kitchen queue tickets, instant notifications, and printable table QR codes.
            </p>
          </div>
          <div className="mt-6 pt-4 border-t border-white/10 flex items-center justify-between text-xs font-bold uppercase tracking-[0.14em] text-[#e8be84]">
            <span>Open Live Room →</span>
            <span className="text-white/65 tabular-nums font-semibold">
              {activeOrders} active
            </span>
          </div>
        </motion.button>
      </div>
    </div>
  );
}
