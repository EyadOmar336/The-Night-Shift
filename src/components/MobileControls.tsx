import { useRef, useState } from 'react';
import { Backpack, Flashlight, Hand, Radio, Footprints, ArrowDownToLine, Mic, MicOff } from 'lucide-react';
import { t } from '../shared/i18n';
import { Language } from '../shared/types';

interface MobileControlsProps {
  language: Language;
  visible: boolean;
  micActive: boolean;
  onMove: (x: number, y: number) => void;
  onLook: (dx: number, dy: number) => void;
  onSprint: (active: boolean) => void;
  onCrouch: () => void;
  onFlashlight: () => void;
  onToggleMic: () => void;
  onOpenBackpack: () => void;
  onInteract: () => void;
  onPing: () => void;
}

export function MobileControls({
  language,
  visible,
  micActive,
  onMove,
  onLook,
  onSprint,
  onCrouch,
  onFlashlight,
  onToggleMic,
  onOpenBackpack,
  onInteract,
  onPing,
}: MobileControlsProps) {
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const moveOriginRef = useRef<{ id: number; x: number; y: number } | null>(null);
  const lookTouchRef = useRef<{ id: number; x: number; y: number } | null>(null);

  if (!visible) return null;

  const handleMoveStart = (e: React.TouchEvent) => {
    const touch = e.changedTouches[0];
    if (!touch) return;
    moveOriginRef.current = { id: touch.identifier, x: touch.clientX, y: touch.clientY };
  };

  const handleMoveChange = (e: React.TouchEvent) => {
    const origin = moveOriginRef.current;
    if (!origin) return;
    const touch = Array.from(e.changedTouches).find((tc) => tc.identifier === origin.id);
    if (!touch) return;
    const maxR = 42;
    let dx = touch.clientX - origin.x;
    let dy = touch.clientY - origin.y;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    setKnob({ x: dx, y: dy });
    onMove(dx / maxR, dy / maxR);
  };

  const handleMoveEnd = () => {
    moveOriginRef.current = null;
    setKnob({ x: 0, y: 0 });
    onMove(0, 0);
  };

  const handleLookStart = (e: React.TouchEvent) => {
    const touch = e.changedTouches[0];
    if (!touch) return;
    lookTouchRef.current = { id: touch.identifier, x: touch.clientX, y: touch.clientY };
  };

  const handleLookMove = (e: React.TouchEvent) => {
    const prev = lookTouchRef.current;
    if (!prev) return;
    const touch = Array.from(e.changedTouches).find((tc) => tc.identifier === prev.id);
    if (!touch) return;
    onLook(touch.clientX - prev.x, touch.clientY - prev.y);
    prev.x = touch.clientX;
    prev.y = touch.clientY;
  };

  const handleLookEnd = () => {
    lookTouchRef.current = null;
  };

  return (
    <div className="fixed inset-0 z-15 md:hidden pointer-events-none">
      {/* Right-half touch drag area for camera look */}
      <div
        className="fixed inset-y-16 end-0 w-1/2 pointer-events-auto touch-none"
        onTouchStart={handleLookStart}
        onTouchMove={handleLookMove}
        onTouchEnd={handleLookEnd}
        onTouchCancel={handleLookEnd}
      />

      {/* Left Virtual Joystick */}
      <div
        className="fixed bottom-8 start-6 w-28 h-28 rounded-full bg-black/45 border border-white/20 flex items-center justify-center pointer-events-auto touch-none"
        onTouchStart={handleMoveStart}
        onTouchMove={handleMoveChange}
        onTouchEnd={handleMoveEnd}
        onTouchCancel={handleMoveEnd}
      >
        <div
          className="w-11 h-11 rounded-full bg-[#d69e48]/75 border border-[#f5d08a]"
          style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }}
        />
      </div>

      {/* Dedicated Backpack button above mobile action pad */}
      <button
        type="button"
        onClick={onOpenBackpack}
        className="fixed bottom-36 end-5 w-12 h-12 rounded-full bg-[#d69e48]/22 border border-[#d69e48]/60 flex items-center justify-center text-[#f7e5c3] pointer-events-auto"
        aria-label={t(language, 'backpack_title')}
      >
        <Backpack className="w-5 h-5" />
      </button>

      {/* Right Action Buttons (>= 44px touch targets) */}
      <div className="fixed bottom-7 end-5 grid grid-cols-3 gap-2 pointer-events-auto">
        <button
          type="button"
          onClick={onPing}
          className="w-12 h-12 rounded-full bg-black/60 border border-white/20 flex items-center justify-center text-[#c7cfd6]"
          aria-label={t(language, 'ping_btn')}
        >
          <Radio className="w-5 h-5" />
        </button>
        <button
          type="button"
          onClick={onFlashlight}
          className="w-12 h-12 rounded-full bg-black/60 border border-white/20 flex items-center justify-center text-[#d69e48]"
          aria-label={t(language, 'light_btn')}
        >
          <Flashlight className="w-5 h-5" />
        </button>
        <button
          type="button"
          onClick={onInteract}
          className="w-12 h-12 rounded-full bg-[#d69e48]/85 border border-[#f5d08a] flex items-center justify-center text-[#0a0c0e]"
          aria-label={t(language, 'interact_btn')}
        >
          <Hand className="w-5 h-5" />
        </button>
        <button
          type="button"
          onClick={onToggleMic}
          className={`w-12 h-12 rounded-full border flex items-center justify-center ${
            micActive
              ? 'bg-[#d69e48]/30 border-[#d69e48] text-[#f5d08a]'
              : 'bg-black/60 border-white/20 text-[#9aa4ad]'
          }`}
          aria-label={t(language, 'mic_label')}
        >
          {micActive ? <Mic className="w-5 h-5" /> : <MicOff className="w-5 h-5" />}
        </button>
        <button
          type="button"
          onClick={onCrouch}
          className="w-12 h-12 rounded-full bg-black/60 border border-white/20 flex items-center justify-center text-[#c7cfd6]"
          aria-label={t(language, 'crouch_btn')}
        >
          <ArrowDownToLine className="w-5 h-5" />
        </button>
        <button
          type="button"
          onTouchStart={() => onSprint(true)}
          onTouchEnd={() => onSprint(false)}
          onTouchCancel={() => onSprint(false)}
          className="w-12 h-12 rounded-full bg-black/60 border border-white/20 flex items-center justify-center text-[#8fb1c9]"
          aria-label={t(language, 'sprint_btn')}
        >
          <Footprints className="w-5 h-5" />
        </button>
      </div>
    </div>
  );
}
