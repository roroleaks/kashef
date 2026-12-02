import React from 'react';
import { Header } from '@/components/Header';
import { Footer } from '@/components/Footer';
import { HomeView } from '@/components/HomeView';
import { getCalibrationSummary } from '@/lib/detectors/summary';

export default function Home() {
  // Read from the model file at build time on the server; only this small summary reaches the browser.
  const calibration = getCalibrationSummary();
  return (
    <div className="flex flex-col min-h-screen">
      <Header />
      <HomeView calibration={calibration} />
      <Footer />
    </div>
  );
}
