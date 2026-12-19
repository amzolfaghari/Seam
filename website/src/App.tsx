import { MotionConfig } from "framer-motion";
import { useGithubData } from "@/hooks/useGithubData";
import { Navbar } from "@/components/Navbar";
import { HeroSection } from "@/components/HeroSection";
import { PhilosophyStrip } from "@/components/PhilosophyStrip";
import { BentoFeatures } from "@/components/BentoFeatures";
import { DownloadCenter } from "@/components/DownloadCenter";
import { QuickStartSection } from "@/components/QuickStartSection";
import { TrustCenter } from "@/components/TrustCenter";
import { FaqRoadmapSection } from "@/components/FaqRoadmapSection";
import { Footer } from "@/components/Footer";

export function App() {
  const github = useGithubData();

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen bg-[#09090B] text-[#F8FAFC] selection:bg-[#6366F1]/30">
        <Navbar stars={github.stars} />
        <main>
          <HeroSection tagName={github.tagName} releaseUrl={github.releaseUrl} />
          <PhilosophyStrip />
          <BentoFeatures />
          <DownloadCenter github={github} />
          <QuickStartSection />
          <TrustCenter />
          <FaqRoadmapSection />
        </main>
        <Footer />
      </div>
    </MotionConfig>
  );
}
