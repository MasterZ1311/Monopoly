import { Sparkles } from '@react-three/drei';
import {
  TRANSIT_BRIDGE_PAIRS,
  ULTIMATE_INNER_TUNNEL_INDEX,
  ULTIMATE_OUTER_TUNNEL_INDEX,
  ULTIMATE_SUBWAY_INDEX,
} from '@monopoly/shared';
import { useEcoGraphics, type TabletopTheme } from '../../../utils/theme';
import { GlbModel } from '../three/GlbModel';
import {
  MEGA_INNER_RADIUS,
  MEGA_OUTER_RADIUS,
  getMegaSpaceTransform,
} from './megaBoardGeometry';
import {
  ULTIMATE_INNER_RADIUS,
  ULTIMATE_INNER_Y,
  ULTIMATE_MIDDLE_RADIUS,
  ULTIMATE_OUTER_RADIUS,
  ULTIMATE_TRANSIT_SEGMENTS,
  getUltimateSpaceTransform,
} from './ultimateBoardGeometry';

/**
 * Grounded tabletop plinth surface + gold architectural molding trims
 * surrounding both the Polygon 81 and Ultimate 120 Mega boards.
 */
export function MegaArchitecturalTrim({
  isUltimate,
  theme,
}: {
  isUltimate: boolean;
  theme: TabletopTheme;
}) {
  const isEco = useEcoGraphics();

  if (isUltimate) {
    const outerRimSize = ULTIMATE_OUTER_RADIUS * 2 + 2.85;
    const midTrimSize = ULTIMATE_MIDDLE_RADIUS * 2 + 2.02;
    const innerTrimSize = ULTIMATE_INNER_RADIUS * 2 + 1.62;
    const feltBorderSize = ULTIMATE_INNER_RADIUS * 2 - 1.2;

    return (
      <group>
        {/* Studio Slate Desk Plinth beneath board */}
        <mesh position={[0, -0.07, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <circleGeometry args={[32, 48]} />
          <meshStandardMaterial color="#090F1D" roughness={0.92} metalness={0.08} />
        </mesh>

        {/* Brushed Champagne Gold Outer Trim Collar */}
        <mesh position={[0, -0.01, 0]} receiveShadow>
          <boxGeometry args={[outerRimSize, 0.06, outerRimSize]} />
          <meshStandardMaterial color="#D97706" metalness={0.82} roughness={0.28} />
        </mesh>

        {/* Gold Trim Band on Middle Classic Track Terrace */}
        <mesh position={[0, ULTIMATE_INNER_Y - 0.105, 0]}>
          <boxGeometry args={[midTrimSize, 0.02, midTrimSize]} />
          <meshStandardMaterial color="#F59E0B" metalness={0.78} roughness={0.3} />
        </mesh>

        {/* Gold Cornice Frame around Inner VIP Plaza */}
        <mesh position={[0, ULTIMATE_INNER_Y - 0.035, 0]}>
          <boxGeometry args={[innerTrimSize, 0.025, innerTrimSize]} />
          <meshStandardMaterial color="#FBBF24" metalness={0.84} roughness={0.24} />
        </mesh>

        {/* Center Felt Brass Diamond Inlay Frame */}
        <mesh position={[0, ULTIMATE_INNER_Y + 0.008, 0]} rotation={[-Math.PI / 2, 0, Math.PI / 4]}>
          <ringGeometry args={[feltBorderSize * 0.34, feltBorderSize * 0.355, 4]} />
          <meshStandardMaterial color="#F59E0B" metalness={0.8} roughness={0.26} />
        </mesh>
      </group>
    );
  }

  return (
    <group>
      {/* Studio Desk Plinth beneath Polygon board */}
      <mesh position={[0, -0.07, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <circleGeometry args={[30, 48]} />
        <meshStandardMaterial color="#090F1D" roughness={0.92} metalness={0.08} />
      </mesh>

      {/* Outer Heptagon Champagne-Gold Bevel Trim Collar */}
      <mesh position={[0, -0.01, 0]} receiveShadow>
        <cylinderGeometry args={[MEGA_OUTER_RADIUS + 1.4, MEGA_OUTER_RADIUS + 1.48, 0.06, 7]} />
        <meshStandardMaterial color="#D97706" metalness={0.82} roughness={0.28} />
      </mesh>

      {/* Recessed Twilight Valley Ring between Outer Heptagon and Inner Pentagon */}
      <mesh position={[0, 0.095, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <ringGeometry args={[MEGA_INNER_RADIUS + 0.9, MEGA_OUTER_RADIUS - 1.15, 36]} />
        <meshStandardMaterial color={theme.sceneBg} roughness={0.95} metalness={0.05} />
      </mesh>

      {/* Inner Pentagon Gold Crown Molding */}
      <mesh position={[0, 0.145, 0]} receiveShadow>
        <cylinderGeometry args={[MEGA_INNER_RADIUS + 0.96, MEGA_INNER_RADIUS + 1.04, 0.05, 5]} />
        <meshStandardMaterial color="#F59E0B" metalness={0.85} roughness={0.25} />
      </mesh>

      {/* Center Vault Circular Brass Border Ring */}
      <mesh position={[0, 0.312, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[4.3, 4.48, 48]} />
        <meshStandardMaterial color="#FBBF24" metalness={0.86} roughness={0.22} />
      </mesh>

      {/* Subtle Ambient Gold Sparkles around Central Mega Vault (skipped in Eco Mode) */}
      {!isEco && (
        <Sparkles
          position={[0, 1.35, -0.85]}
          count={18}
          scale={[3.2, 1.6, 3.2]}
          size={2.2}
          speed={0.35}
          color="#FDE68A"
          opacity={0.7}
        />
      )}
    </group>
  );
}

/**
 * Center monuments and beveled card shoe decks rendered atop the center felt.
 */
export function MegaCenterArenaDecor({ isUltimate }: { isUltimate: boolean }) {
  const isEco = useEcoGraphics();

  if (isUltimate) {
    return (
      <group>
        {/* Sculpted India Gate Sovereign Triumph Arch Plaza */}
        <GlbModel
          url="/assets/models/india-monument.glb"
          position={[0, ULTIMATE_INNER_Y + 0.005, -2.5]}
          scale={1.65}
          fallback={
            <group position={[0, ULTIMATE_INNER_Y + 0.005, -2.5]}>
              <mesh position={[0, 0.12, 0]} castShadow={!isEco}>
                <cylinderGeometry args={[0.72, 0.82, 0.24, 8]} />
                <meshStandardMaterial color="#1E293B" metalness={0.6} roughness={0.35} />
              </mesh>
              <mesh position={[-0.3, 0.58, 0]} castShadow={!isEco}>
                <boxGeometry args={[0.22, 0.72, 0.32]} />
                <meshStandardMaterial color="#D9A066" roughness={0.75} />
              </mesh>
              <mesh position={[0.3, 0.58, 0]} castShadow={!isEco}>
                <boxGeometry args={[0.22, 0.72, 0.32]} />
                <meshStandardMaterial color="#D9A066" roughness={0.75} />
              </mesh>
              <mesh position={[0, 1.0, 0]} castShadow={!isEco}>
                <boxGeometry args={[0.92, 0.18, 0.36]} />
                <meshStandardMaterial color="#F59E0B" metalness={0.8} roughness={0.25} />
              </mesh>
            </group>
          }
        />

        {/* Three Diagonal Card Decks Mirroring Classic Ultimate Center Board */}
        <GlbModel
          url="/assets/models/card-stack-deck.glb"
          accentColor="#F97316"
          position={[-2.6, ULTIMATE_INNER_Y + 0.005, -1.45]}
          rotation={[0, Math.PI / 4, 0]}
          scale={1.2}
          fallback={<group />}
        />
        <GlbModel
          url="/assets/models/card-stack-deck.glb"
          accentColor="#0EA5E9"
          position={[-2.6, ULTIMATE_INNER_Y + 0.005, 1.6]}
          rotation={[0, -Math.PI / 4, 0]}
          scale={1.2}
          fallback={<group />}
        />
        <GlbModel
          url="/assets/models/card-stack-deck.glb"
          accentColor="#10B981"
          position={[2.6, ULTIMATE_INNER_Y + 0.005, -1.45]}
          rotation={[0, -Math.PI / 4, 0]}
          scale={1.2}
          fallback={<group />}
        />

        {!isEco && (
          <Sparkles
            position={[0, ULTIMATE_INNER_Y + 1.05, -2.5]}
            count={14}
            scale={[2.2, 1.2, 2.2]}
            size={2}
            speed={0.3}
            color="#FCD34D"
            opacity={0.65}
          />
        )}
      </group>
    );
  }

  return (
    <group>
      {/* Sculpted Central Mega Vault Monument */}
      <GlbModel
        url="/assets/models/mega-vault.glb"
        position={[0, 0.31, -0.85]}
        scale={2.25}
        fallback={
          <group position={[0, 0.31, -0.85]}>
            <mesh castShadow={!isEco} receiveShadow>
              <cylinderGeometry args={[0.75, 0.85, 0.72, 16]} />
              <meshStandardMaterial color="#1E293B" metalness={0.7} roughness={0.35} />
            </mesh>
            <mesh position={[0, 0.38, 0]} castShadow={!isEco}>
              <torusGeometry args={[0.52, 0.08, 12, 24]} />
              <meshStandardMaterial color="#F59E0B" metalness={0.8} roughness={0.25} />
            </mesh>
          </group>
        }
      />

      {/* Action & Chance 3D Card Shoes flanking the Vault */}
      <GlbModel
        url="/assets/models/card-stack-deck.glb"
        accentColor="#8B5CF6"
        position={[-2.35, 0.31, -0.85]}
        rotation={[0, 0.32, 0]}
        scale={1.15}
        fallback={<group />}
      />
      <GlbModel
        url="/assets/models/card-stack-deck.glb"
        accentColor="#F97316"
        position={[2.35, 0.31, -0.85]}
        rotation={[0, -0.32, 0]}
        scale={1.15}
        fallback={<group />}
      />
    </group>
  );
}

/**
 * Architectural space landmarks: Atal Tunnel Portals and Delhi Metro / Transit Hub Canopies.
 */
export function MegaLandmarks3D({ isUltimate }: { isUltimate: boolean }) {
  if (isUltimate) {
    const outerTunnel = getUltimateSpaceTransform(ULTIMATE_OUTER_TUNNEL_INDEX);
    const innerTunnel = getUltimateSpaceTransform(ULTIMATE_INNER_TUNNEL_INDEX);
    const subwayCorner = getUltimateSpaceTransform(ULTIMATE_SUBWAY_INDEX);

    return (
      <group>
        {[outerTunnel, innerTunnel].map((t) => {
          const dirX = Math.sign(t.x);
          const dirZ = Math.sign(t.z);
          const facingRotY = Math.atan2(-dirX, -dirZ);
          const dist = t.track === 'INNER' ? 0.36 : 0.52;
          return (
            <GlbModel
              key={t.index}
              url="/assets/models/tunnel-arch.glb"
              position={[t.x + dirX * dist, t.y + 0.04, t.z + dirZ * dist]}
              rotation={[0, facingRotY, 0]}
              scale={t.track === 'INNER' ? 0.72 : 0.88}
              fallback={<group />}
            />
          );
        })}

        <GlbModel
          url="/assets/models/metro-canopy.glb"
          position={[
            subwayCorner.x + Math.sign(subwayCorner.x) * 0.52,
            subwayCorner.y + 0.04,
            subwayCorner.z + Math.sign(subwayCorner.z) * 0.52,
          ]}
          rotation={[
            0,
            Math.atan2(-Math.sign(subwayCorner.x), -Math.sign(subwayCorner.z)),
            0,
          ]}
          scale={0.95}
          fallback={<group />}
        />
      </group>
    );
  }

  return (
    <group>
      {TRANSIT_BRIDGE_PAIRS.map(({ inner }) => {
        const t = getMegaSpaceTransform(inner);
        const offsetBack = -t.depth * 0.32;
        const ox = offsetBack * Math.sin(t.rotY);
        const oz = offsetBack * Math.cos(t.rotY);
        return (
          <GlbModel
            key={inner}
            url="/assets/models/metro-canopy.glb"
            position={[t.x + ox, t.y + 0.04, t.z + oz]}
            rotation={[0, t.rotY, 0]}
            scale={0.62}
            fallback={<group />}
          />
        );
      })}
    </group>
  );
}

interface TileFootprint {
  x: number;
  y: number;
  z: number;
  width: number;
  depth: number;
  rotY: number;
}

/**
 * Exact half-extent of a rotated rectangular tile projected onto unit direction (dx, dz).
 * Used to trim transit connectors cleanly to the empty gap between tile edges so they
 * never overlap tile text or pass through player tokens.
 */
function tileHalfExtentAlong(tile: TileFootprint, dirX: number, dirZ: number): number {
  const c = Math.cos(tile.rotY);
  const s = Math.sin(tile.rotY);
  const projX = Math.abs(dirX * c - dirZ * s);
  const projZ = Math.abs(dirX * s + dirZ * c);
  return (tile.width * 0.5) * projX + (tile.depth * 0.5) * projZ;
}

/**
 * Low-profile deck-level transit bridges spanning strictly between tile edges (never over tiles/tokens).
 */
export function MegaTransitViaducts3D({
  highlighted,
  isUltimate,
}: {
  highlighted: boolean;
  isUltimate: boolean;
}) {
  const rawPairs: Array<{ key: string; a: TileFootprint; b: TileFootprint }> = isUltimate
    ? ULTIMATE_TRANSIT_SEGMENTS.map((seg) => ({
        key: `${seg.fromIndex}-${seg.toIndex}`,
        a: getUltimateSpaceTransform(seg.fromIndex),
        b: getUltimateSpaceTransform(seg.toIndex),
      }))
    : TRANSIT_BRIDGE_PAIRS.map(({ outer, inner }) => ({
        key: `${outer}-${inner}`,
        a: getMegaSpaceTransform(outer),
        b: getMegaSpaceTransform(inner),
      }));

  const segments = rawPairs
    .map(({ key, a, b }) => {
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const rawLen = Math.hypot(dx, dz);
      if (rawLen < 0.01) return null;

      const dirX = dx / rawLen;
      const dirZ = dz / rawLen;
      const clearance = 0.08;
      const trimStart = tileHalfExtentAlong(a, dirX, dirZ) + clearance;
      const trimEnd = tileHalfExtentAlong(b, dirX, dirZ) + clearance;
      const gapLen = rawLen - trimStart - trimEnd;
      if (gapLen <= 0.15) return null;

      const sx = a.x + dirX * trimStart;
      const sz = a.z + dirZ * trimStart;
      const ex = b.x - dirX * trimEnd;
      const ez = b.z - dirZ * trimEnd;

      // Seat flush on the deck between the two tracks (below both tile top surfaces).
      const deckY = Math.min(a.y, b.y) - (isUltimate ? 0.015 : 0.02);

      return {
        key,
        mx: (sx + ex) / 2,
        my: deckY,
        mz: (sz + ez) / 2,
        len: gapLen,
        angle: Math.atan2(dz, dx),
      };
    })
    .filter((s): s is NonNullable<typeof s> => s !== null);

  return (
    <group>
      {segments.map((seg) => (
        <group key={seg.key} position={[seg.mx, seg.my, seg.mz]} rotation={[0, -seg.angle, 0]}>
          <GlbModel
            url="/assets/models/transit-viaduct.glb"
            scale={[seg.len, Math.min(0.45, seg.len * 0.12), 0.72]}
            fallback={
              <group>
                {/* Flush recessed transit track bed */}
                <mesh position={[0, 0.008, 0]} receiveShadow>
                  <boxGeometry args={[seg.len, 0.02, 0.22]} />
                  <meshStandardMaterial
                    color={highlighted ? '#0E7490' : '#475569'}
                    emissive={highlighted ? '#0284C7' : '#0F172A'}
                    emissiveIntensity={highlighted ? 0.45 : 0.1}
                    metalness={0.55}
                    roughness={0.38}
                  />
                </mesh>
                {/* Subtle twin edge rail lines */}
                {[-0.085, 0.085].map((rz) => (
                  <mesh key={rz} position={[0, 0.02, rz]}>
                    <boxGeometry args={[seg.len * 0.96, 0.01, 0.022]} />
                    <meshStandardMaterial
                      color={highlighted ? '#7DD3FC' : '#94A3B8'}
                      emissive={highlighted ? '#38BDF8' : '#000000'}
                      emissiveIntensity={highlighted ? 0.6 : 0}
                      metalness={0.7}
                      roughness={0.3}
                    />
                  </mesh>
                ))}
              </group>
            }
          />
          {highlighted && (
            <mesh position={[0, 0.022, 0]}>
              <boxGeometry args={[seg.len * 0.94, 0.01, 0.06]} />
              <meshStandardMaterial
                color="#38BDF8"
                emissive="#0EA5E9"
                emissiveIntensity={0.85}
                roughness={0.25}
              />
            </mesh>
          )}
        </group>
      ))}
    </group>
  );
}
