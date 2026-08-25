import React from 'react';
import { useApp } from '../context/AppContext';
import { Smartphone, Monitor, Wifi, Battery, Signal } from 'lucide-react';

interface MobileDeviceFrameProps {
  children: React.ReactNode;
}

export const MobileDeviceFrame: React.FC<MobileDeviceFrameProps> = ({ children }) => {
  const { isMobileSimulator, setIsMobileSimulator, currentUser } = useApp();

  if (!isMobileSimulator) {
    return <>{children}</>;
  }

  return (
    <div className="min-h-screen bg-slate-950/90 py-8 px-4 flex flex-col items-center justify-center animate-in fade-in duration-300">
      
      {/* Mobile Simulator Controls bar */}
      <div className="mb-4 flex items-center justify-between w-full max-w-sm px-2 text-white text-xs">
        <div className="flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse"></span>
          <span className="font-bold text-slate-200">Mobile Viewport Simulator</span>
        </div>
        <button
          onClick={() => setIsMobileSimulator(false)}
          className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold flex items-center gap-1 transition"
        >
          <Monitor className="w-3.5 h-3.5" />
          <span>Exit to Full Desktop</span>
        </button>
      </div>

      {/* Smartphone Device Mockup */}
      <div className="w-full max-w-[410px] bg-slate-900 rounded-[48px] p-3.5 shadow-2xl ring-1 ring-slate-700 shadow-black/80 relative">
        
        {/* Hardware Bezel & Speaker */}
        <div className="absolute top-6 left-1/2 -translate-x-1/2 w-28 h-4 bg-slate-950 rounded-full z-50 flex items-center justify-center">
          <div className="w-10 h-1 bg-slate-800 rounded-full"></div>
          <div className="w-2.5 h-2.5 rounded-full bg-slate-900 ml-3 ring-1 ring-slate-800"></div>
        </div>

        {/* Screen Container */}
        <div className="bg-slate-100 dark:bg-slate-950 rounded-[38px] overflow-hidden flex flex-col h-[780px] border border-slate-800 relative">
          
          {/* Simulated Mobile Status Bar */}
          <div className="bg-slate-900 text-white text-[11px] px-6 pt-3 pb-2 flex items-center justify-between font-semibold select-none z-40">
            <span>09:41</span>
            <div className="flex items-center gap-1.5 opacity-90 text-[10px]">
              <Signal className="w-3 h-3" />
              <Wifi className="w-3 h-3" />
              <Battery className="w-3.5 h-3.5" />
            </div>
          </div>

          {/* Screen Content (Scrollable) */}
          <div className="flex-1 overflow-y-auto p-3 scrollbar-thin">
            {children}
          </div>

          {/* Home Bar Indicator */}
          <div className="bg-slate-950 py-1.5 flex justify-center">
            <div className="w-32 h-1 bg-slate-600 rounded-full"></div>
          </div>

        </div>
      </div>
    </div>
  );
};
