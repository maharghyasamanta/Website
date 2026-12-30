/**
 * Standard Indian FSSAI vegetarian mark (green dot inside a green-bordered white square).
 */
export interface VegMarkProps {
  size?: 'sm' | 'md';
  className?: string;
}

export default function VegMark({ size = 'sm', className = '' }: VegMarkProps) {
  const outer = size === 'md' ? 'w-5 h-5 border-[1.75px] rounded-[3px]' : 'w-4 h-4 border-[1.5px] rounded-[2.5px]';
  const dot = size === 'md' ? 'w-2.5 h-2.5' : 'w-2 h-2';

  return (
    <span
      role="img"
      aria-label="Vegetarian"
      title="Vegetarian"
      className={`inline-flex items-center justify-center bg-white border-[#1f8a36] shrink-0 ${outer} ${className}`}
    >
      <span className={`block rounded-full bg-[#1f8a36] ${dot}`} />
    </span>
  );
}
