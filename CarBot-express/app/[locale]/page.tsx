import { HeroSection } from '@/components/sections/HeroSection';
import { SocialProofSection } from '@/components/sections/SocialProofSection';
import { WhatIsSection } from '@/components/sections/WhatIsSection';
import { PainsSection } from '@/components/sections/PainsSection';
import { EcosystemSection } from '@/components/sections/EcosystemSection';
import { AgentsSection } from '@/components/sections/AgentsSection';
import { ShowcaseSection } from '@/components/sections/ShowcaseSection';
import { HowItWorksSection } from '@/components/sections/HowItWorksSection';
import { GlobalMapSection } from '@/components/sections/GlobalMapSection';
import { UniversitySection } from '@/components/sections/UniversitySection';
import { TestimonialsSection } from '@/components/sections/TestimonialsSection';
import { FAQSection } from '@/components/sections/FAQSection';
import { CTASection } from '@/components/sections/CTASection';

export default function HomePage() {
  return (
    <>
      <HeroSection />
      <SocialProofSection />
      <WhatIsSection />
      <PainsSection />
      <EcosystemSection />
      <AgentsSection />
      <ShowcaseSection />
      <HowItWorksSection />
      <GlobalMapSection />
      <UniversitySection />
      <TestimonialsSection />
      <FAQSection />
      <CTASection />
    </>
  );
}
