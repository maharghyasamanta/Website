import { ROOM_LAYOUT, type TableConfig } from './config';
import type { DerivedTableState } from './orders';
import type { TableHighlightState } from './useDining';

interface ChairPos {
  seatNumber: number;
  cx: number;
  cy: number;
  r: number;
}

function computeSeatPositions(table: TableConfig): ChairPos[] {
  const positions: ChairPos[] = [];
  const { x, y, width, height, seats, shape } = table;
  const r = 10;

  if (shape === 'round') {
    const orbit = Math.max(width, height) / 2 + 19;
    for (let i = 0; i < seats; i++) {
      const angle = (i / seats) * Math.PI * 2 - Math.PI / 2;
      positions.push({
        seatNumber: i + 1,
        cx: x + Math.cos(angle) * orbit,
        cy: y + Math.sin(angle) * orbit,
        r,
      });
    }
    return positions;
  }

  // Rectangular tables: split seats evenly along top and bottom edges
  const topCount = Math.ceil(seats / 2);
  const bottomCount = seats - topCount;
  const offsetY = height / 2 + 19;

  for (let i = 0; i < topCount; i++) {
    const fraction = (i + 1) / (topCount + 1);
    positions.push({
      seatNumber: i + 1,
      cx: x - width / 2 + width * fraction,
      cy: y - offsetY,
      r,
    });
  }
  for (let j = 0; j < bottomCount; j++) {
    const fraction = (j + 1) / (bottomCount + 1);
    positions.push({
      seatNumber: topCount + j + 1,
      cx: x - width / 2 + width * fraction,
      cy: y + offsetY,
      r,
    });
  }
  return positions;
}

function getTableAriaLabel(ts: DerivedTableState): string {
  const parts = [ts.table.label, ts.table.area, `${ts.table.seats} seats`];
  if (ts.status === 'available') {
    parts.push('available');
  } else if (ts.status === 'occupied') {
    parts.push('occupied, no open orders');
  } else if (ts.status === 'ready_to_serve') {
    parts.push(
      `occupied, ${ts.readyOrderCount} ${ts.readyOrderCount === 1 ? 'order' : 'orders'} ready to serve`
    );
  } else {
    parts.push(
      `occupied, ${ts.openOrderCount} open ${ts.openOrderCount === 1 ? 'order' : 'orders'}`
    );
  }
  return parts.join(', ');
}

interface FloorPlanProps {
  tableStates: DerivedTableState[];
  selectedTableId?: string | null;
  highlight?: TableHighlightState | null;
  compact?: boolean;
  interactive?: boolean;
  onSelectTable?: (tableId: string) => void;
}

export default function FloorPlan({
  tableStates,
  selectedTableId = null,
  highlight = null,
  compact = false,
  interactive = true,
  onSelectTable,
}: FloorPlanProps) {
  const { viewBoxWidth, viewBoxHeight, fixtures } = ROOM_LAYOUT;

  return (
    <div className="w-full overflow-hidden rounded-2xl bg-[#0e0805] border border-[#cf9e61]/22 p-2 sm:p-3 flex justify-center">
      <svg
        viewBox={`0 0 ${viewBoxWidth} ${viewBoxHeight}`}
        role="img"
        aria-label="Resutoran dining room floor plan"
        className="block w-full h-auto max-h-[58vh] select-none"
      >
        <defs>
          <radialGradient id="resutoran-room-glow" cx="50%" cy="42%" r="68%">
            <stop offset="0%" stopColor="#26140a" />
            <stop offset="100%" stopColor="#0d0704" />
          </radialGradient>
        </defs>

        {/* Room background */}
        <rect
          x="10"
          y="10"
          width={viewBoxWidth - 20}
          height={viewBoxHeight - 20}
          rx="22"
          fill="url(#resutoran-room-glow)"
          stroke="rgba(207, 158, 97, 0.25)"
          strokeWidth="2"
        />

        {/* Subtle floor grid */}
        <g opacity="0.12" stroke="#d0a473" strokeWidth="1">
          {[140, 280, 420, 560, 700].map((gx) => (
            <line key={gx} x1={gx} y1="18" x2={gx} y2={viewBoxHeight - 18} />
          ))}
          {[125, 245, 365].map((gy) => (
            <line key={gy} x1="18" y1={gy} x2={viewBoxWidth - 18} y2={gy} />
          ))}
        </g>

        {/* Area labels */}
        {!compact && (
          <g
            fill="rgba(232, 190, 132, 0.45)"
            fontSize="11"
            fontWeight="700"
            letterSpacing="2.4"
            fontFamily="Archivo, Manrope, sans-serif"
          >
            <text x="165" y="76" textAnchor="middle">
              WINDOW
            </text>
            <text x="425" y="92" textAnchor="middle">
              FAMILY
            </text>
            <text x="310" y="469" textAnchor="middle">
              BANQUET
            </text>
            <text x="685" y="152" textAnchor="middle">
              TERRACE
            </text>
          </g>
        )}

        {/* Entrance & Kitchen Pass fixtures */}
        {fixtures.map((fx) => (
          <g key={fx.id}>
            <rect
              x={fx.x}
              y={fx.y}
              width={fx.width}
              height={fx.height}
              rx="10"
              fill={fx.id === 'kitchen' ? 'rgba(208, 164, 115, 0.14)' : 'rgba(255, 255, 255, 0.06)'}
              stroke={fx.id === 'kitchen' ? 'rgba(208, 164, 115, 0.5)' : 'rgba(255, 255, 255, 0.24)'}
              strokeWidth="1.5"
              strokeDasharray={fx.id === 'entrance' ? '5 4' : undefined}
            />
            <text
              x={fx.x + fx.width / 2}
              y={fx.y + fx.height / 2 + 5}
              textAnchor="middle"
              fill={fx.id === 'kitchen' ? '#e8be84' : 'rgba(255,255,255,0.8)'}
              fontSize={compact ? 14 : 13}
              fontWeight="700"
              letterSpacing="1.6"
              fontFamily="Archivo, Manrope, sans-serif"
            >
              {fx.label.toUpperCase()}
            </text>
          </g>
        ))}

        {/* Tables */}
        {tableStates.map((ts) => {
          const { table, status, openOrderCount, readyOrderCount } = ts;
          const isSelected = selectedTableId === table.id;
          const isHighlighted = highlight?.tableId === table.id;
          const highlightedSeat = isHighlighted ? highlight?.seat ?? null : null;
          const seats = computeSeatPositions(table);

          const isOccupied = status !== 'available';
          const hasActiveOrder = status === 'order_active' || status === 'ready_to_serve';
          const isReady = status === 'ready_to_serve';

          const fillColor = isOccupied ? '#B91C1C' : '#0f2419';
          const baseStroke = isOccupied ? '#fca5a5' : '#34d399';
          const ringColor = isReady ? '#34d399' : '#d0a473';

          const handleActivate = () => {
            if (interactive && onSelectTable) {
              onSelectTable(table.id);
            }
          };

          const ariaLabel = getTableAriaLabel(ts);

          return (
            <g
              key={table.id}
              data-testid={`room-table-${table.id}`}
              data-state={status}
              data-highlighted={isHighlighted ? 'true' : 'false'}
              role={interactive ? 'button' : undefined}
              tabIndex={interactive ? 0 : undefined}
              aria-label={ariaLabel}
              aria-pressed={interactive ? isSelected : undefined}
              onClick={handleActivate}
              onKeyDown={(e) => {
                if (!interactive) return;
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  handleActivate();
                }
              }}
              className={
                interactive
                  ? 'cursor-pointer outline-none focus-visible:[&>rect.table-focus]:opacity-100 focus-visible:[&>circle.table-focus]:opacity-100'
                  : undefined
              }
            >
              {/* Triggered 10s pulse glow ring when new order arrives */}
              {isHighlighted &&
                (table.shape === 'round' ? (
                  <circle
                    cx={table.x}
                    cy={table.y}
                    r={table.width / 2 + 13}
                    fill="none"
                    stroke="#d0a473"
                    strokeWidth="6"
                    className="motion-safe:animate-pulse"
                  />
                ) : (
                  <rect
                    x={table.x - table.width / 2 - 13}
                    y={table.y - table.height / 2 - 13}
                    width={table.width + 26}
                    height={table.height + 26}
                    rx="28"
                    fill="none"
                    stroke="#d0a473"
                    strokeWidth="6"
                    className="motion-safe:animate-pulse"
                  />
                ))}

              {/* Static active-order caramel ring or ready ring */}
              {(hasActiveOrder || isSelected) &&
                (table.shape === 'round' ? (
                  <circle
                    cx={table.x}
                    cy={table.y}
                    r={table.width / 2 + 7}
                    fill="none"
                    stroke={isSelected && !hasActiveOrder ? '#f3cfa5' : ringColor}
                    strokeWidth={hasActiveOrder ? '4' : '2.5'}
                  />
                ) : (
                  <rect
                    x={table.x - table.width / 2 - 7}
                    y={table.y - table.height / 2 - 7}
                    width={table.width + 14}
                    height={table.height + 14}
                    rx="22"
                    fill="none"
                    stroke={isSelected && !hasActiveOrder ? '#f3cfa5' : ringColor}
                    strokeWidth={hasActiveOrder ? '4' : '2.5'}
                  />
                ))}

              {/* Keyboard focus ring */}
              {table.shape === 'round' ? (
                <circle
                  className="table-focus opacity-0 pointer-events-none"
                  cx={table.x}
                  cy={table.y}
                  r={table.width / 2 + 18}
                  fill="none"
                  stroke="#ffffff"
                  strokeWidth="3"
                  strokeDasharray="6 4"
                />
              ) : (
                <rect
                  className="table-focus opacity-0 pointer-events-none"
                  x={table.x - table.width / 2 - 18}
                  y={table.y - table.height / 2 - 18}
                  width={table.width + 36}
                  height={table.height + 36}
                  rx="30"
                  fill="none"
                  stroke="#ffffff"
                  strokeWidth="3"
                  strokeDasharray="6 4"
                />
              )}

              {/* Chairs for every seat */}
              {seats.map((seat) => {
                const isSeatAlert = highlightedSeat === seat.seatNumber;
                return (
                  <g key={seat.seatNumber}>
                    <circle
                      cx={seat.cx}
                      cy={seat.cy}
                      r={isSeatAlert ? seat.r + 3 : seat.r}
                      fill={isSeatAlert ? '#d0a473' : isOccupied ? 'rgba(185, 28, 28, 0.45)' : 'rgba(52, 211, 153, 0.2)'}
                      stroke={isSeatAlert ? '#ffffff' : isOccupied ? '#fca5a5' : '#34d399'}
                      strokeWidth={isSeatAlert ? '2.5' : '1.5'}
                      className={isSeatAlert ? 'motion-safe:animate-pulse' : undefined}
                    />
                    {!compact && (
                      <text
                        x={seat.cx}
                        y={seat.cy + 3.5}
                        textAnchor="middle"
                        fill={isSeatAlert ? '#15100a' : '#ffffff'}
                        fontSize="9.5"
                        fontWeight="800"
                        fontFamily="Manrope, sans-serif"
                      >
                        {seat.seatNumber}
                      </text>
                    )}
                    {isSeatAlert && !compact && (() => {
                      const isBottom = seat.cy > table.y;
                      const pillY = isBottom ? seat.cy + 15 : seat.cy - 32;
                      return (
                        <g>
                          <rect
                            x={seat.cx - 26}
                            y={pillY}
                            width="52"
                            height="17"
                            rx="8.5"
                            fill="#d0a473"
                          />
                          <text
                            x={seat.cx}
                            y={pillY + 12}
                            textAnchor="middle"
                            fill="#15100a"
                            fontSize="9.5"
                            fontWeight="800"
                            fontFamily="Archivo, Manrope, sans-serif"
                          >
                            SEAT {seat.seatNumber}
                          </text>
                        </g>
                      );
                    })()}
                  </g>
                );
              })}

              {/* Table body */}
              {table.shape === 'round' ? (
                <circle
                  cx={table.x}
                  cy={table.y}
                  r={table.width / 2}
                  fill={fillColor}
                  stroke={baseStroke}
                  strokeWidth="2.5"
                />
              ) : (
                <rect
                  x={table.x - table.width / 2}
                  y={table.y - table.height / 2}
                  width={table.width}
                  height={table.height}
                  rx="16"
                  fill={fillColor}
                  stroke={baseStroke}
                  strokeWidth="2.5"
                />
              )}

              {/* Table label & state subtitle */}
              <text
                x={table.x}
                y={table.y - (compact ? -5 : 4)}
                textAnchor="middle"
                fill="#ffffff"
                fontSize={compact ? 16 : 18}
                fontWeight="800"
                fontFamily="Archivo, Manrope, sans-serif"
              >
                {compact ? table.label.replace('Table ', 'T') : table.label}
              </text>
              {!compact && (
                <text
                  x={table.x}
                  y={table.y + 18}
                  textAnchor="middle"
                  fill={isOccupied ? 'rgba(255,255,255,0.92)' : '#6ee7b7'}
                  fontSize="11.5"
                  fontWeight="600"
                  fontFamily="Manrope, sans-serif"
                >
                  {isOccupied
                    ? isReady
                      ? `${readyOrderCount} ready`
                      : openOrderCount > 0
                      ? `${openOrderCount} active`
                      : 'Occupied'
                    : 'Available'}
                </text>
              )}

              {/* Open order count badge (caramel) */}
              {openOrderCount > 0 && (
                <g transform={`translate(${table.x + table.width / 2 - 4}, ${table.y - table.height / 2 + 4})`}>
                  <circle cx="0" cy="0" r="15" fill="#d0a473" stroke="#15100a" strokeWidth="2.5" />
                  <text
                    x="0"
                    y="5"
                    textAnchor="middle"
                    fill="#15100a"
                    fontSize="13"
                    fontWeight="900"
                    fontFamily="Archivo, Manrope, sans-serif"
                  >
                    {openOrderCount}
                  </text>
                </g>
              )}

              {/* Ready to serve green check badge */}
              {isReady && (
                <g transform={`translate(${table.x - table.width / 2 + 4}, ${table.y - table.height / 2 + 4})`}>
                  <circle cx="0" cy="0" r="14" fill="#10b981" stroke="#0d0704" strokeWidth="2.5" />
                  <path
                    d="M-5.5 0.5 L-1.5 4.5 L6 -4"
                    fill="none"
                    stroke="#062116"
                    strokeWidth="3"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </g>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}
