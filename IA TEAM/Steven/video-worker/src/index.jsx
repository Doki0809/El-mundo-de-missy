import { Composition } from 'remotion';
import { CarBotVideo } from './compositions/CarBotVideo';

export const RemotionRoot = () => {
  return (
    <>
      <Composition
        id="CarBotVideo"
        component={CarBotVideo}
        durationInFrames={900} // 30s at 30fps
        fps={30}
        width={1080}
        height={1920}
        defaultProps={{
          hook:         '¿Tu dealer pierde clientes ahora mismo?',
          problem:      'Los leads llegan pero nadie responde a tiempo.',
          solution:     'CarBot responde automáticamente 24/7 y organiza todos tus leads.',
          benefit:      'Más orden. Más seguimiento. Más oportunidades convertidas.',
          cta:          'Contáctanos ahora',
          voiceSrc:     null,
          musicSrc:     null,
          logoSrc:      null,
          characterSrc: null,
        }}
      />
    </>
  );
};
