import React from 'react';

/** Gelombang latar seperti di layar kiosk. Hanya hiasan. */
export const Waves: React.FC = () => (
  <svg aria-hidden viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 w-full h-full pointer-events-none">
    <path d="M0 390C150 300 330 330 470 400S700 250 850 270s250 90 420 30 210-190 330-170V330c-170-20-260 120-420 150s-240-70-380-10-230 150-400 90S140 480 0 530Z" fill="var(--wave-1)" />
    <path d="M-20 690C160 560 330 600 470 690s250 130 400 20" fill="none" stroke="var(--wave-2)" strokeWidth="34" strokeLinecap="round" />
    <path d="M1180-20c90 110 250 90 440 20" fill="none" stroke="var(--wave-2)" strokeWidth="46" />
  </svg>
);
