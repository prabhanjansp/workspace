import { AnimatedMapRoute } from './AnimatedMapRoute';
import { FeatureShowcase } from './FeatureShowcase';
import { HeroSection } from './HeroSection';
import { HowItWorksSection, LandingFooter } from './HowItWorksAndFooter';
import { InteractivePreview } from './InteractivePreview';
import { LandingHeader } from './LandingHeader';

export function LandingPage() {
  return (
    <div className="min-h-screen bg-canvas text-ink">
      <LandingHeader />
      <main>
        <HeroSection />
        <AnimatedMapRoute />
        <FeatureShowcase />
        <InteractivePreview />
        <HowItWorksSection />
      </main>
      <LandingFooter />
    </div>
  );
}
