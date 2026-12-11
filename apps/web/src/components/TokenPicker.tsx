import { Component, type ReactNode, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { PLAYER_COLORS, TOKEN_IDS, type TokenId } from '@monopoly/shared';
import { Check, Palette } from 'lucide-react';
import { TOKEN_META } from '../utils/tokens';
import { useEcoGraphics } from '../utils/theme';
import { TokenSculpture } from './board/three/Token3D';
import { TokenGlyph } from './TokenIconBadge';

interface TokenPickerProps {
  selected: TokenId;
  takenTokens?: TokenId[];
  onSelect: (token: TokenId) => void;
  selectedColor?: string;
  takenColors?: string[];
  onSelectColor?: (colorHex: string) => void;
  disabled?: boolean;
}

class PreviewErrorBoundary extends Component<
  { fallback: ReactNode; children: ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };

  static getDerivedStateFromError(): { hasError: boolean } {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

interface TokenGridItem3DProps {
  id: TokenId;
  index: number;
  cols: number;
  rows: number;
  isSelected: boolean;
  isHovered: boolean;
  isTaken: boolean;
  colorHex: string;
}

function TokenGridItem3D({
  id,
  index,
  cols,
  rows,
  isSelected,
  isHovered,
  isTaken,
  colorHex,
}: TokenGridItem3DProps) {
  const { viewport } = useThree();
  const hoverGroupRef = useRef<THREE.Group>(null);
  const spinGroupRef = useRef<THREE.Group>(null);

  const col = index % cols;
  const row = Math.floor(index / cols);
  const cellW = viewport.width / cols;
  const cellH = viewport.height / rows;

  const baseX = (col - (cols - 1) / 2) * cellW;
  const baseY = ((rows - 1) / 2 - row) * cellH + cellH * 0.08;
  const fitScale = Math.min(cellW, cellH) * 1.12;

  useFrame((state, delta) => {
    const hoverGrp = hoverGroupRef.current;
    const spinGrp = spinGroupRef.current;
    if (!hoverGrp || !spinGrp) return;

    const dt = Math.min(delta, 0.05);
    const active = isHovered || isSelected;
    const bob = isHovered
      ? Math.sin(state.clock.elapsedTime * 4.5) * 0.045
      : isSelected
        ? Math.sin(state.clock.elapsedTime * 2.8) * 0.028
        : 0;
    const targetLift = (isHovered ? 0.14 : isSelected ? 0.09 : 0) + bob;
    hoverGrp.position.y = THREE.MathUtils.lerp(hoverGrp.position.y, targetLift, Math.min(1, dt * 12));

    const targetScale = fitScale * (isHovered ? 1.24 : isSelected ? 1.16 : isTaken ? 0.8 : 0.94);
    const curScale = hoverGrp.scale.x || fitScale;
    const nextScale = THREE.MathUtils.lerp(curScale, targetScale, Math.min(1, dt * 12));
    hoverGrp.scale.setScalar(nextScale);

    const spinSpeed = isHovered ? 2.2 : isSelected ? 1.15 : isTaken ? 0 : 0.28;
    spinGrp.rotation.y += dt * spinSpeed;
  });

  const displayColor = isTaken ? '#475569' : colorHex;

  return (
    <group position={[baseX, baseY, 0]}>
      <group ref={hoverGroupRef} scale={fitScale}>
        <group rotation={[0.42, 0, 0]}>
          <group ref={spinGroupRef}>
            {/* Coin pedestal base */}
            <mesh position={[0, 0.03, 0]}>
              <cylinderGeometry args={[0.2, 0.22, 0.06, 20]} />
              <meshStandardMaterial
                color={displayColor}
                roughness={isTaken ? 0.8 : 0.28}
                metalness={isTaken ? 0.15 : 0.55}
              />
            </mesh>
            <mesh position={[0, 0.064, 0]} rotation={[-Math.PI / 2, 0, 0]}>
              <ringGeometry args={[0.15, 0.19, 20]} />
              <meshStandardMaterial
                color={isSelected ? '#FACC15' : '#F8FAFC'}
                roughness={0.25}
                metalness={0.7}
              />
            </mesh>
            <group position={[0, 0.06, 0]}>
              <TokenSculpture token={id} colorHex={displayColor} />
            </group>
          </group>
        </group>
      </group>
    </group>
  );
}

function TokenShowcaseStage({
  selected,
  hovered,
  takenTokens,
  colorHex,
}: {
  selected: TokenId;
  hovered: TokenId | null;
  takenTokens: TokenId[];
  colorHex: string;
}) {
  const takenSet = useMemo(() => new Set(takenTokens), [takenTokens]);

  return (
    <>
      <ambientLight intensity={0.95} />
      <directionalLight position={[4, 6, 8]} intensity={1.75} color="#FFF8EB" />
      <directionalLight position={[-4, -2, 6]} intensity={0.85} color="#93C5FD" />
      {TOKEN_IDS.map((id, idx) => (
        <TokenGridItem3D
          key={id}
          id={id}
          index={idx}
          cols={4}
          rows={4}
          isSelected={selected === id}
          isHovered={hovered === id}
          isTaken={selected !== id && takenSet.has(id)}
          colorHex={colorHex}
        />
      ))}
    </>
  );
}

export function TokenPicker({
  selected,
  takenTokens = [],
  onSelect,
  selectedColor,
  takenColors = [],
  onSelectColor,
  disabled = false,
}: TokenPickerProps) {
  const [hoveredToken, setHoveredToken] = useState<TokenId | null>(null);
  const isEco = useEcoGraphics();

  const activeColor = selectedColor ?? TOKEN_META[selected].defaultColor;
  const takenColorSet = useMemo(
    () => new Set(takenColors.map((c) => c.toLowerCase())),
    [takenColors],
  );

  const fallbackSvgGrid = (
    <div className="grid grid-cols-4 gap-2">
      {TOKEN_IDS.map((id) => {
        const meta = TOKEN_META[id];
        const isSelected = selected === id;
        const isTaken = !isSelected && takenTokens.includes(id);

        return (
          <button
            key={id}
            type="button"
            disabled={disabled || isTaken}
            onClick={() => onSelect(id)}
            title={isTaken ? `${meta.label} (Taken)` : meta.label}
            className={`flex flex-col items-center justify-center rounded-xl border px-2 py-2.5 text-xs transition ${
              isSelected
                ? 'border-emerald-400 bg-emerald-500/20 text-white shadow-sm ring-1 ring-emerald-400/50'
                : isTaken
                  ? 'cursor-not-allowed border-slate-800 bg-slate-900/40 text-slate-600 opacity-50'
                  : 'border-slate-700/80 bg-slate-800/60 text-slate-200 hover:border-slate-500 hover:bg-slate-800'
            }`}
          >
            <span
              className="flex h-8 w-8 items-center justify-center rounded-full border border-white/60 text-white shadow"
              style={{ backgroundColor: isTaken ? '#475569' : activeColor }}
            >
              <TokenGlyph token={id} className="h-4 w-4" />
            </span>
            <span className="mt-1.5 truncate text-[11px] font-medium">{meta.label}</span>
          </button>
        );
      })}
    </div>
  );

  return (
    <div className="space-y-3">
      {/* Unified 4x4 Interactive 3D Hover Showcase */}
      <div className="relative h-[304px] sm:h-[328px] w-full overflow-hidden rounded-2xl border border-slate-700/80 bg-gradient-to-b from-slate-900/95 via-slate-950/90 to-slate-900/95 shadow-inner">
        <PreviewErrorBoundary fallback={fallbackSvgGrid}>
          <div className="pointer-events-none absolute inset-0">
            <Canvas
              orthographic
              dpr={[1, isEco ? 1 : 1.5]}
              gl={{
                alpha: true,
                antialias: !isEco,
                powerPreference: isEco ? 'low-power' : 'default',
              }}
              camera={{ position: [0, 0, 8], zoom: 96, near: 0.1, far: 30 }}
            >
              <TokenShowcaseStage
                selected={selected}
                hovered={hoveredToken}
                takenTokens={takenTokens}
                colorHex={activeColor}
              />
            </Canvas>
          </div>
        </PreviewErrorBoundary>

        {/* Transparent Interactive Overlay Grid Aligned 1:1 with 3D Token Cells */}
        <div className="relative z-10 grid h-full w-full grid-cols-4 grid-rows-4">
          {TOKEN_IDS.map((id) => {
            const meta = TOKEN_META[id];
            const isSelected = selected === id;
            const isTaken = !isSelected && takenTokens.includes(id);

            return (
              <button
                key={id}
                type="button"
                disabled={disabled || isTaken}
                onClick={() => onSelect(id)}
                onPointerEnter={() => !isTaken && setHoveredToken(id)}
                onPointerLeave={() => setHoveredToken((cur) => (cur === id ? null : cur))}
                onFocus={() => !isTaken && setHoveredToken(id)}
                onBlur={() => setHoveredToken((cur) => (cur === id ? null : cur))}
                title={isTaken ? `${meta.label} (Taken)` : `Select ${meta.label}`}
                aria-label={`${meta.label}${isTaken ? ' (Taken)' : ''}`}
                className={`group relative flex flex-col items-center justify-end border border-slate-800/70 pb-1.5 px-1 transition-all focus:outline-none ${
                  isSelected
                    ? 'bg-emerald-500/12 ring-2 ring-inset ring-emerald-400/80'
                    : isTaken
                      ? 'cursor-not-allowed bg-slate-950/60 opacity-45'
                      : 'hover:bg-white/[0.04] hover:ring-1 hover:ring-inset hover:ring-white/30'
                }`}
              >
                {isSelected && (
                  <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399]" />
                )}
                {isTaken && (
                  <span className="absolute right-1.5 top-1.5 rounded bg-slate-800/90 px-1 py-0.5 text-[8px] font-bold uppercase text-slate-400">
                    Taken
                  </span>
                )}
                <span
                  className={`max-w-full truncate rounded-md px-1.5 py-0.5 text-[10px] font-bold tracking-tight transition ${
                    isSelected
                      ? 'bg-emerald-500/20 text-emerald-200'
                      : isTaken
                        ? 'text-slate-500'
                        : 'text-slate-300 group-hover:text-white'
                  }`}
                >
                  {meta.label}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Player Colour Selector (16 Swatches + Custom Color Picker) */}
      {onSelectColor && (
        <div className="rounded-xl border border-slate-700/80 bg-slate-950/60 p-2.5 space-y-2">
          <div className="flex items-center justify-between text-[11px]">
            <span className="inline-flex items-center gap-1.5 font-semibold text-slate-300">
              <Palette className="h-3.5 w-3.5 text-emerald-400" />
              Token Colour
            </span>
            <span className="inline-flex items-center gap-1.5 font-mono text-[10px] text-slate-400">
              <span
                className="inline-block h-3 w-3 rounded-full border border-white/60"
                style={{ backgroundColor: activeColor }}
              />
              {activeColor.toUpperCase()}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {PLAYER_COLORS.map((hex) => {
              const isCurrent = activeColor.toLowerCase() === hex.toLowerCase();
              const isColorTaken = !isCurrent && takenColorSet.has(hex.toLowerCase());
              return (
                <button
                  key={hex}
                  type="button"
                  disabled={disabled || isColorTaken}
                  onClick={() => onSelectColor(hex)}
                  title={isColorTaken ? `${hex} (Taken by another player)` : `Choose colour ${hex}`}
                  aria-label={`Colour ${hex}${isColorTaken ? ' taken' : ''}`}
                  className={`relative flex h-6 w-6 items-center justify-center rounded-full border-2 transition ${
                    isCurrent
                      ? 'scale-110 border-white ring-2 ring-emerald-400/70'
                      : isColorTaken
                        ? 'cursor-not-allowed border-slate-800 opacity-30'
                        : 'border-white/30 hover:scale-110 hover:border-white/80'
                  }`}
                  style={{ backgroundColor: hex }}
                >
                  {isCurrent && <Check className="h-3 w-3 text-white drop-shadow" />}
                </button>
              );
            })}

            <label
              title="Pick any custom colour"
              className="ml-auto inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-700 bg-slate-800/80 px-2 py-1 text-[10px] font-semibold text-slate-200 hover:bg-slate-700"
            >
              <span>Custom</span>
              <input
                type="color"
                disabled={disabled}
                value={activeColor}
                onChange={(e) => onSelectColor(e.target.value)}
                aria-label="Pick custom token colour"
                className="h-4 w-5 cursor-pointer border-0 bg-transparent p-0"
              />
            </label>
          </div>
        </div>
      )}
    </div>
  );
}
