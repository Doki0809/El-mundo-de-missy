import React from 'react';
import {
  AbsoluteFill,
  Audio,
  Sequence,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
  Img,
  staticFile,
} from 'remotion';

// ─── Brand colors ─────────────────────────────────────────────────────────────
const COLORS = {
  red:       '#a80101',
  redBright: '#ff1919',
  white:     '#ffffff',
  black:     '#000000',
  dark:      '#171820',
  gray:      '#f5f5f5',
};

// ─── Animated text component ─────────────────────────────────────────────────
function AnimatedText({ text, style = {}, delay = 0, color = COLORS.white, size = 52, weight = 800, align = 'center' }) {
  const frame  = useCurrentFrame();
  const { fps } = useVideoConfig();

  const opacity = spring({ frame: frame - delay, fps, config: { damping: 20, stiffness: 80 } });
  const y       = interpolate(Math.max(0, frame - delay), [0, 15], [30, 0], { extrapolateRight: 'clamp' });

  return (
    <div style={{
      fontFamily:  'Montserrat, sans-serif',
      fontWeight:  weight,
      fontSize:    size,
      color,
      textAlign:   align,
      opacity,
      transform:   `translateY(${y}px)`,
      lineHeight:  1.2,
      textShadow:  '0 2px 8px rgba(0,0,0,0.6)',
      padding:     '0 40px',
      ...style,
    }}>
      {text}
    </div>
  );
}

// ─── Red accent bar ───────────────────────────────────────────────────────────
function AccentBar({ delay = 0, width = '80%', top }) {
  const frame   = useCurrentFrame();
  const { fps } = useVideoConfig();
  const scaleX  = spring({ frame: frame - delay, fps, config: { damping: 18, stiffness: 100 } });

  return (
    <div style={{
      position:        'absolute',
      top,
      left:            '10%',
      width:           `calc(${width} * ${scaleX})`,
      height:          4,
      backgroundColor: COLORS.redBright,
      borderRadius:    2,
    }} />
  );
}

// ─── Notification badge (animated) ───────────────────────────────────────────
function NotificationBadge({ text, delay = 0, top = 200, left = 60 }) {
  const frame   = useCurrentFrame();
  const { fps } = useVideoConfig();
  const opacity = spring({ frame: frame - delay, fps, config: { damping: 15 } });
  const scale   = spring({ frame: frame - delay, fps, from: 0.5, to: 1, config: { damping: 12, stiffness: 120 } });

  return (
    <div style={{
      position:        'absolute',
      top,
      left,
      backgroundColor: COLORS.red,
      color:           COLORS.white,
      fontFamily:      'Montserrat, sans-serif',
      fontWeight:      700,
      fontSize:        28,
      padding:         '12px 24px',
      borderRadius:    40,
      opacity,
      transform:       `scale(${scale})`,
      boxShadow:       '0 4px 20px rgba(168,1,1,0.5)',
      zIndex:          10,
    }}>
      {text}
    </div>
  );
}

// ─── Scene backgrounds ────────────────────────────────────────────────────────
function SceneBackground({ type }) {
  const frame = useCurrentFrame();

  const gradients = {
    hook:     `radial-gradient(ellipse at 30% 40%, #2a0000 0%, ${COLORS.dark} 70%)`,
    problem:  `radial-gradient(ellipse at 70% 30%, #1a0a0a 0%, ${COLORS.dark} 70%)`,
    solution: `radial-gradient(ellipse at 50% 60%, #0a0a1a 0%, ${COLORS.dark} 70%)`,
    benefit:  `radial-gradient(ellipse at 20% 70%, #001a0a 0%, ${COLORS.dark} 70%)`,
    cta:      `radial-gradient(ellipse at 50% 50%, #2a0000 0%, #000000 70%)`,
  };

  const pulse = Math.sin(frame * 0.05) * 0.03 + 0.97;

  return (
    <AbsoluteFill style={{
      background:  gradients[type] || gradients.hook,
      transform:   `scale(${pulse})`,
    }}>
      {/* Grid lines for tech feel */}
      <div style={{
        position:   'absolute',
        inset:      0,
        backgroundImage: `
          linear-gradient(rgba(168,1,1,0.06) 1px, transparent 1px),
          linear-gradient(90deg, rgba(168,1,1,0.06) 1px, transparent 1px)
        `,
        backgroundSize: '60px 60px',
      }} />
      {/* Red vertical accent */}
      <div style={{
        position:        'absolute',
        left:            0,
        top:             0,
        width:           6,
        height:          '100%',
        backgroundColor: COLORS.red,
      }} />
    </AbsoluteFill>
  );
}

// ─── Scene: Hook (0–3s) ───────────────────────────────────────────────────────
function HookScene({ hook, logoSrc }) {
  const frame   = useCurrentFrame();
  const { fps } = useVideoConfig();
  const logoOp  = spring({ frame: frame - 10, fps, config: { damping: 20 } });

  return (
    <AbsoluteFill style={{ justifyContent: 'center', alignItems: 'center', flexDirection: 'column', gap: 24 }}>
      <SceneBackground type="hook" />

      {/* CarBot logo */}
      {logoSrc && (
        <div style={{ position: 'absolute', top: 60, right: 50, opacity: logoOp }}>
          <Img src={logoSrc} style={{ width: 160, objectFit: 'contain' }} />
        </div>
      )}

      {/* Hook text */}
      <div style={{ position: 'relative', textAlign: 'center', zIndex: 2 }}>
        <AnimatedText
          text={hook}
          size={68}
          weight={900}
          color={COLORS.white}
          delay={0}
        />
        <AccentBar delay={8} top={120} />
      </div>
    </AbsoluteFill>
  );
}

// ─── Scene: Problem (3–8s) ────────────────────────────────────────────────────
function ProblemScene({ problem }) {
  return (
    <AbsoluteFill style={{ justifyContent: 'center', alignItems: 'center', flexDirection: 'column', gap: 32 }}>
      <SceneBackground type="problem" />

      <NotificationBadge text="⚠️ PROBLEMA" delay={0} top={180} left={60} />

      <div style={{ position: 'relative', zIndex: 2, textAlign: 'center', paddingTop: 80 }}>
        <AnimatedText text={problem} size={58} weight={700} color={COLORS.white} delay={5} />
        <AccentBar delay={12} top={180} />
        <AnimatedText
          text="Tu dealer puede estar perdiendo ventas ahora mismo."
          size={36}
          weight={500}
          color="rgba(255,255,255,0.7)"
          delay={15}
          style={{ marginTop: 24 }}
        />
      </div>
    </AbsoluteFill>
  );
}

// ─── Scene: Solution (8–18s) ──────────────────────────────────────────────────
function SolutionScene({ solution, characterSrc }) {
  const frame   = useCurrentFrame();
  const { fps } = useVideoConfig();
  const charY   = spring({ frame, fps, from: 100, to: 0, config: { damping: 16, stiffness: 60 } });
  const charOp  = interpolate(frame, [0, 12], [0, 1], { extrapolateRight: 'clamp' });

  return (
    <AbsoluteFill style={{ justifyContent: 'center', alignItems: 'center', flexDirection: 'column' }}>
      <SceneBackground type="solution" />

      {/* Character */}
      {characterSrc && (
        <div style={{
          position:  'absolute',
          bottom:    0,
          right:     40,
          opacity:   charOp,
          transform: `translateY(${charY}px)`,
          zIndex:    1,
        }}>
          <Img src={characterSrc} style={{ height: 700, objectFit: 'contain' }} />
        </div>
      )}

      {/* CarBot badge */}
      <div style={{
        position:        'absolute',
        top:             140,
        left:            50,
        backgroundColor: COLORS.red,
        color:           COLORS.white,
        fontFamily:      'Montserrat, sans-serif',
        fontWeight:      900,
        fontSize:        34,
        padding:         '10px 28px',
        borderRadius:    8,
        zIndex:          2,
      }}>
        CarBot IA
      </div>

      <div style={{ position: 'relative', zIndex: 2, textAlign: 'left', padding: '0 50px', alignSelf: 'flex-start', marginTop: 80 }}>
        <AnimatedText text={solution} size={56} weight={700} color={COLORS.white} delay={0} align="left" />
        <AccentBar delay={8} top={200} />
        <AnimatedText
          text="Responde. Organiza. Convierte."
          size={38}
          weight={600}
          color={COLORS.redBright}
          delay={12}
          align="left"
          style={{ marginTop: 20 }}
        />
      </div>
    </AbsoluteFill>
  );
}

// ─── Scene: Benefit (18–25s) ──────────────────────────────────────────────────
function BenefitScene({ benefit }) {
  const items = benefit.split('.').filter(Boolean).slice(0, 3);

  return (
    <AbsoluteFill style={{ justifyContent: 'center', alignItems: 'flex-start', flexDirection: 'column', paddingLeft: 60 }}>
      <SceneBackground type="benefit" />

      <AnimatedText text="Con CarBot:" size={44} weight={700} color={COLORS.redBright} delay={0} align="left" />

      {items.map((item, i) => (
        <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 16, marginTop: 20, zIndex: 2 }}>
          <div style={{
            width: 12, height: 12, borderRadius: '50%',
            backgroundColor: COLORS.redBright, flexShrink: 0,
          }} />
          <AnimatedText
            text={item.trim()}
            size={46}
            weight={600}
            color={COLORS.white}
            delay={i * 8 + 5}
            align="left"
          />
        </div>
      ))}
    </AbsoluteFill>
  );
}

// ─── Scene: CTA (25s–end) ─────────────────────────────────────────────────────
function CTAScene({ cta, logoSrc }) {
  const frame   = useCurrentFrame();
  const { fps } = useVideoConfig();
  const pulse   = 1 + Math.sin(frame * 0.15) * 0.04;
  const logoOp  = spring({ frame, fps, config: { damping: 20 } });

  return (
    <AbsoluteFill style={{ justifyContent: 'center', alignItems: 'center', flexDirection: 'column', gap: 40 }}>
      <SceneBackground type="cta" />

      {logoSrc && (
        <div style={{ opacity: logoOp, zIndex: 2 }}>
          <Img src={logoSrc} style={{ width: 280, objectFit: 'contain' }} />
        </div>
      )}

      <div style={{
        backgroundColor: COLORS.red,
        padding:         '24px 60px',
        borderRadius:    60,
        transform:       `scale(${pulse})`,
        zIndex:          2,
        boxShadow:       '0 8px 32px rgba(168,1,1,0.6)',
      }}>
        <AnimatedText text={cta} size={52} weight={900} color={COLORS.white} delay={0} />
      </div>

      <AnimatedText
        text="carbot.com.do  |  @carbotrd"
        size={30}
        weight={500}
        color="rgba(255,255,255,0.5)"
        delay={10}
      />
    </AbsoluteFill>
  );
}

// ─── Main composition ─────────────────────────────────────────────────────────
export const CarBotVideo = ({
  hook       = '¿Tu dealer pierde clientes por falta de seguimiento?',
  problem    = 'Los leads llegan pero nadie responde a tiempo.',
  solution   = 'CarBot responde automáticamente 24/7 y organiza todos tus leads en un CRM.',
  benefit    = 'Más orden. Más seguimiento. Más ventas atendidas.',
  cta        = 'Contáctanos ahora',
  voiceSrc   = null,
  musicSrc   = null,
  logoSrc    = null,
  characterSrc = null,
}) => {
  const { fps, durationInFrames } = useVideoConfig();

  // Scene timing (at 30fps)
  // Hook:     0–90f   (0–3s)
  // Problem:  90–240f (3–8s)
  // Solution: 240–540f (8–18s)
  // Benefit:  540–750f (18–25s)
  // CTA:      750–end  (25s–30s)

  return (
    <AbsoluteFill style={{ backgroundColor: COLORS.dark, fontFamily: 'Montserrat, sans-serif' }}>

      {/* Background music — low volume */}
      {musicSrc && (
        <Audio src={musicSrc} volume={0.18} />
      )}

      {/* Voice over */}
      {voiceSrc && (
        <Audio src={voiceSrc} volume={1} />
      )}

      {/* Hook */}
      <Sequence from={0} durationInFrames={90}>
        <HookScene hook={hook} logoSrc={logoSrc} />
      </Sequence>

      {/* Problem */}
      <Sequence from={90} durationInFrames={150}>
        <ProblemScene problem={problem} />
      </Sequence>

      {/* Solution */}
      <Sequence from={240} durationInFrames={300}>
        <SolutionScene solution={solution} characterSrc={characterSrc} />
      </Sequence>

      {/* Benefit */}
      <Sequence from={540} durationInFrames={210}>
        <BenefitScene benefit={benefit} />
      </Sequence>

      {/* CTA */}
      <Sequence from={750} durationInFrames={durationInFrames - 750}>
        <CTAScene cta={cta} logoSrc={logoSrc} />
      </Sequence>

    </AbsoluteFill>
  );
};
