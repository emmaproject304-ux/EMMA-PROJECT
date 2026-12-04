import { useEffect, useRef, useState } from "react";
import { QrCode } from "lucide-react";
import { EMMA_ACRONYM } from "../data/emmaContent";
import type { AppSection } from "../types";

interface HeroOverviewProps {
  onNavigate: (section: AppSection) => void;
}

type MascotExpression = "abierto" | "alegria" | "asombro" | "carino";

const MASCOT_SEQUENCE: MascotExpression[] = ["abierto", "alegria", "asombro", "carino"];

const MASCOT_ARIA_LABELS: Record<MascotExpression | "mareado", string> = {
  abierto: "Mascota EMMA con ojos abiertos siguiendo el puntero",
  alegria: "Mascota EMMA con expresión de alegría",
  asombro: "Mascota EMMA con expresión de asombro",
  carino: "Mascota EMMA con expresión de cariño",
  mareado: "Mascota EMMA mareada por dar vueltas con el ratón",
};

function AnimatedRobotMascot({
  expression,
  isDizzy,
  onTriggerDizzy,
  popTick,
}: {
  expression: MascotExpression;
  isDizzy: boolean;
  onTriggerDizzy: () => void;
  popTick: number;
}) {
  const mascotRef = useRef<HTMLDivElement | null>(null);
  const triggerDizzyRef = useRef(onTriggerDizzy);
  triggerDizzyRef.current = onTriggerDizzy;

  useEffect(() => {
    if (typeof window === "undefined") return;
    const finePointerQuery = window.matchMedia?.("(pointer: fine)");
    if (finePointerQuery && !finePointerQuery.matches) return;

    let rafId = 0;
    let latestX = 0;
    let latestY = 0;

    let prevPos: { x: number; y: number } | null = null;
    let prevAngle: number | null = null;
    let accumulatedAngle = 0;
    let lastMoveTime = 0;

    const updateLook = () => {
      rafId = 0;
      const el = mascotRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;

      // Face center within 140x140 viewBox sits around (60, 57) -> ~43% X, ~41% Y
      const faceCenterX = rect.left + rect.width * 0.43;
      const faceCenterY = rect.top + rect.height * 0.41;

      const dx = latestX - faceCenterX;
      const dy = latestY - faceCenterY;
      const dist = Math.hypot(dx, dy) || 1;
      const strength = Math.min(1, dist / 180);

      const lookX = (dx / dist) * 3.4 * strength;
      const lookY = (dy / dist) * 2.8 * strength;

      el.style.setProperty("--emma-look-x", `${lookX.toFixed(2)}px`);
      el.style.setProperty("--emma-look-y", `${lookY.toFixed(2)}px`);
    };

    const handleMouseMove = (event: MouseEvent) => {
      latestX = event.clientX;
      latestY = event.clientY;
      if (!rafId) {
        rafId = window.requestAnimationFrame(updateLook);
      }

      const now = performance.now();
      if (now - lastMoveTime > 450) {
        accumulatedAngle = 0;
        prevAngle = null;
        prevPos = { x: event.clientX, y: event.clientY };
        lastMoveTime = now;
        return;
      }

      if (!prevPos) {
        prevPos = { x: event.clientX, y: event.clientY };
        lastMoveTime = now;
        return;
      }

      const dxStep = event.clientX - prevPos.x;
      const dyStep = event.clientY - prevPos.y;
      const stepDist = Math.hypot(dxStep, dyStep);
      if (stepDist < 6) return;

      const angle = Math.atan2(dyStep, dxStep);
      if (prevAngle !== null) {
        let delta = angle - prevAngle;
        while (delta > Math.PI) delta -= 2 * Math.PI;
        while (delta <= -Math.PI) delta += 2 * Math.PI;

        if (Math.abs(delta) > 0.03 && Math.abs(delta) < 1.6) {
          if (
            accumulatedAngle !== 0 &&
            Math.sign(delta) !== Math.sign(accumulatedAngle) &&
            Math.abs(delta) > 0.35
          ) {
            accumulatedAngle = delta;
          } else {
            accumulatedAngle += delta;
          }

          if (Math.abs(accumulatedAngle) >= 2.1 * Math.PI) {
            accumulatedAngle = 0;
            triggerDizzyRef.current();
          }
        } else if (Math.abs(delta) >= 1.6) {
          accumulatedAngle = 0;
        }
      }

      prevAngle = angle;
      prevPos = { x: event.clientX, y: event.clientY };
      lastMoveTime = now;
    };

    const handleMouseLeave = () => {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
      accumulatedAngle = 0;
      prevAngle = null;
      prevPos = null;
      const el = mascotRef.current;
      if (el) {
        el.style.setProperty("--emma-look-x", "0px");
        el.style.setProperty("--emma-look-y", "0px");
      }
    };

    window.addEventListener("mousemove", handleMouseMove, { passive: true });
    document.documentElement.addEventListener("mouseleave", handleMouseLeave);

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener("mousemove", handleMouseMove);
      document.documentElement.removeEventListener("mouseleave", handleMouseLeave);
    };
  }, []);

  const activeExpression: MascotExpression | "mareado" = isDizzy ? "mareado" : expression;

  const antennaColor =
    activeExpression === "mareado"
      ? "#C4B5FD"
      : activeExpression === "alegria"
      ? "#FACC15"
      : activeExpression === "asombro"
      ? "#38BDF8"
      : activeExpression === "carino"
      ? "#F472B6"
      : "#60A5FA";

  const eyeTrackingStyle = {
    transform: "translate(var(--emma-look-x, 0px), var(--emma-look-y, 0px))",
    transition: "transform 70ms ease-out",
  };

  return (
    <div
      ref={mascotRef}
      className={`${isDizzy ? "animate-emma-dizzy" : "animate-emma-float"} relative select-none`}
    >
      <div key={popTick} className={popTick > 0 ? "animate-emma-pop" : undefined}>
        <svg
          viewBox="0 0 140 140"
          className="h-16 w-16 drop-shadow-[0_6px_12px_rgba(11,31,58,0.18)] sm:h-28 sm:w-28 md:h-32 md:w-32"
          fill="none"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="robot-blue" x1="20" y1="20" x2="120" y2="120" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#60A5FA" />
              <stop offset="100%" stopColor="#1D4ED8" />
            </linearGradient>
            <linearGradient id="robot-heart" x1="92" y1="44" x2="132" y2="82" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#F9A8D4" />
              <stop offset="50%" stopColor="#93C5FD" />
              <stop offset="100%" stopColor="#FDBA74" />
            </linearGradient>
          </defs>

          {/* Antenna */}
          <path d="M84 30L92 17" stroke="#0B1F3A" strokeWidth="3.5" strokeLinecap="round" />
          <circle cx="94" cy="15" r="6" fill={antennaColor} stroke="#0B1F3A" strokeWidth="2.5" />
          <circle cx="92.5" cy="13.5" r="2" fill="#FFFFFF" />

          {/* Left Earcup */}
          <rect x="14" y="45" width="14" height="28" rx="7" fill="url(#robot-blue)" stroke="#0B1F3A" strokeWidth="3" />
          {/* Right Earcup */}
          <rect x="92" y="45" width="14" height="28" rx="7" fill="url(#robot-blue)" stroke="#0B1F3A" strokeWidth="3" />

          {/* Robot Head */}
          <rect
            x="22"
            y="28"
            width="76"
            height="58"
            rx="26"
            fill="#F0F7FF"
            stroke="#0B1F3A"
            strokeWidth="3.5"
          />

          {/* Digital Face Screen */}
          <rect x="31" y="37" width="58" height="40" rx="18" fill="#0B1F3A" />

          {/* Facial Expression */}
          {activeExpression === "mareado" && (
            <>
              {/* Dizzy spinning spiral eyes + wavy mouth */}
              <g transform="translate(45, 52)">
                <g className="animate-emma-eye-spin">
                  <path
                    d="M 0 0 C 0 -1.5 2 -1.5 2 0 C 2 2.5 -2 2.5 -2 0 C -2 -3.8 4 -3.8 4 0 C 4 5.2 -4.5 5.2 -4.5 0 C -4.5 -6.2 6 -6.2 6 0"
                    stroke="#C4B5FD"
                    strokeWidth="2.1"
                    strokeLinecap="round"
                  />
                </g>
              </g>
              <g transform="translate(75, 52)">
                <g className="animate-emma-eye-spin">
                  <path
                    d="M 0 0 C 0 -1.5 2 -1.5 2 0 C 2 2.5 -2 2.5 -2 0 C -2 -3.8 4 -3.8 4 0 C 4 5.2 -4.5 5.2 -4.5 0 C -4.5 -6.2 6 -6.2 6 0"
                    stroke="#7DD3FC"
                    strokeWidth="2.1"
                    strokeLinecap="round"
                  />
                </g>
              </g>
              <path
                d="M50 64 Q55 60 60 64 T70 64"
                stroke="#FFFFFF"
                strokeWidth="2.6"
                strokeLinecap="round"
              />
              <ellipse cx="40" cy="61" rx="3.4" ry="1.9" fill="#C4B5FD" opacity="0.65" />
              <ellipse cx="80" cy="61" rx="3.4" ry="1.9" fill="#C4B5FD" opacity="0.65" />
            </>
          )}

          {activeExpression === "abierto" && (
            <>
              {/* Open blinking glowing eyes without pupils, following PC mouse cursor */}
              <g className="animate-emma-blink">
                <g style={eyeTrackingStyle}>
                  <ellipse cx="46" cy="52" rx="5.6" ry="6.8" fill="#93C5FD" />
                  <ellipse cx="74" cy="52" rx="5.6" ry="6.8" fill="#93C5FD" />
                </g>
              </g>
              <path
                d="M54 64C57 67 63 67 66 64"
                stroke="#FFFFFF"
                strokeWidth="2.8"
                strokeLinecap="round"
              />
              <ellipse cx="39" cy="61" rx="3.2" ry="1.8" fill="#60A5FA" opacity="0.55" />
              <ellipse cx="81" cy="61" rx="3.2" ry="1.8" fill="#60A5FA" opacity="0.55" />
            </>
          )}

          {activeExpression === "alegria" && (
            <>
              {/* Joyful smiling eyes + big happy smile + pink cheek blush */}
              <path
                d="M39 54C42 46 49 46 52 54"
                stroke="#FDE047"
                strokeWidth="3.6"
                strokeLinecap="round"
              />
              <path
                d="M68 54C71 46 78 46 81 54"
                stroke="#FDE047"
                strokeWidth="3.6"
                strokeLinecap="round"
              />
              <path
                d="M51 60C54 68 66 68 69 60Z"
                fill="#FFFFFF"
                stroke="#FFFFFF"
                strokeWidth="1.5"
                strokeLinejoin="round"
              />
              <ellipse cx="41" cy="62" rx="4" ry="2.4" fill="#F472B6" opacity="0.85" />
              <ellipse cx="79" cy="62" rx="4" ry="2.4" fill="#F472B6" opacity="0.85" />
            </>
          )}

          {activeExpression === "asombro" && (
            <>
              {/* Wide amazed open eyes without pupils (subtly follow pointer) + surprised mouth */}
              <g style={eyeTrackingStyle}>
                <circle cx="45.5" cy="52" r="6.4" fill="#7DD3FC" />
                <circle cx="74.5" cy="52" r="6.4" fill="#7DD3FC" />
              </g>
              <ellipse
                cx="60"
                cy="65.5"
                rx="4.2"
                ry="5"
                fill="#1E3A8A"
                stroke="#FFFFFF"
                strokeWidth="2.4"
              />
              <path d="M40 42L49 40" stroke="#BAE6FD" strokeWidth="2" strokeLinecap="round" />
              <path d="M71 40L80 42" stroke="#BAE6FD" strokeWidth="2" strokeLinecap="round" />
            </>
          )}

          {activeExpression === "carino" && (
            <>
              {/* Heart eyes + gentle smile */}
              <path
                d="M45 57C45 57 38.5 52.5 38.5 48.8C38.5 46.8 40.2 45.2 42.1 45.2C43.4 45.2 44.4 45.9 45 47C45.6 45.9 46.6 45.2 47.9 45.2C49.8 45.2 51.5 46.8 51.5 48.8C51.5 52.5 45 57 45 57Z"
                fill="#F9A8D4"
              />
              <path
                d="M75 57C75 57 68.5 52.5 68.5 48.8C68.5 46.8 70.2 45.2 72.1 45.2C73.4 45.2 74.4 45.9 75 47C75.6 45.9 76.6 45.2 77.9 45.2C79.8 45.2 81.5 46.8 81.5 48.8C81.5 52.5 75 57 75 57Z"
                fill="#F9A8D4"
              />
              <path
                d="M54 63C57 66.5 63 66.5 66 63"
                stroke="#FFFFFF"
                strokeWidth="2.8"
                strokeLinecap="round"
              />
            </>
          )}

          {/* Robot Body */}
          <path
            d="M35 86C35 83 37.5 81 41 81H79C82.5 81 85 83 85 86L88 112C89 118 84 123 78 123H42C36 123 31 118 32 112L35 86Z"
            fill="#F0F7FF"
            stroke="#0B1F3A"
            strokeWidth="3.5"
          />

          {/* Chest Heart */}
          <path
            d="M60 110C60 110 49 102.5 49 95.8C49 92.2 51.8 89.5 55.3 89.5C57.5 89.5 59.2 90.6 60 92.3C60.8 90.6 62.5 89.5 64.7 89.5C68.2 89.5 71 92.2 71 95.8C71 102.5 60 110 60 110Z"
            fill={activeExpression === "carino" ? "url(#robot-heart)" : "url(#robot-blue)"}
            stroke="#0B1F3A"
            strokeWidth="2.2"
          />

          {/* Left Arm */}
          <path
            d="M33 90C24 94 20 105 24 112C27 116 32 114 34 108"
            fill="#DCE9FA"
            stroke="#0B1F3A"
            strokeWidth="3.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Animated Waving Right Arm & Hand */}
          <g className="animate-emma-wave">
            <path
              d="M86 92C95 90 103 82 105 73"
              stroke="#0B1F3A"
              strokeWidth="8"
              strokeLinecap="round"
            />
            <path
              d="M86 92C95 90 103 82 105 73"
              stroke="#DBEAFE"
              strokeWidth="4"
              strokeLinecap="round"
            />
            <circle cx="107" cy="69" r="7.5" fill="#F0F7FF" stroke="#0B1F3A" strokeWidth="2.8" />
            <path d="M104 65L103 60M107 64V59M110 65L112 61" stroke="#0B1F3A" strokeWidth="2.2" strokeLinecap="round" />
          </g>

          {/* Dynamic Floating Accent beside Robot */}
          {activeExpression === "mareado" && (
            <g className="animate-emma-sparkle">
              <circle cx="24" cy="18" r="4" fill="#C4B5FD" stroke="#0B1F3A" strokeWidth="1.8" />
              <circle cx="114" cy="28" r="3.5" fill="#7DD3FC" stroke="#0B1F3A" strokeWidth="1.6" />
              <path
                d="M123 38L125 43L130 45L125 47L123 52L121 47L116 45L121 43L123 38Z"
                fill="#FDE047"
                stroke="#0B1F3A"
                strokeWidth="1.5"
                strokeLinejoin="round"
              />
            </g>
          )}

          {activeExpression === "alegria" && (
            <g className="animate-emma-sparkle">
              <path
                d="M123 30L125.6 37.4L133 40L125.6 42.6L123 50L120.4 42.6L113 40L120.4 37.4L123 30Z"
                fill="#FACC15"
                stroke="#0B1F3A"
                strokeWidth="1.8"
                strokeLinejoin="round"
              />
              <path
                d="M14 22L15.6 26.4L20 28L15.6 29.6L14 34L12.4 29.6L8 28L12.4 26.4L14 22Z"
                fill="#FACC15"
                stroke="#0B1F3A"
                strokeWidth="1.5"
                strokeLinejoin="round"
              />
            </g>
          )}

          {activeExpression === "asombro" && (
            <g className="animate-emma-sparkle">
              <path
                d="M122 28V41"
                stroke="#0B1F3A"
                strokeWidth="4.2"
                strokeLinecap="round"
              />
              <path
                d="M122 28V41"
                stroke="#7DD3FC"
                strokeWidth="2.2"
                strokeLinecap="round"
              />
              <circle cx="122" cy="48" r="2.6" fill="#7DD3FC" stroke="#0B1F3A" strokeWidth="1.6" />
              <path
                d="M14 24L18 31M8 31L14 34"
                stroke="#0B1F3A"
                strokeWidth="2.2"
                strokeLinecap="round"
              />
            </g>
          )}

          {(activeExpression === "abierto" || activeExpression === "carino") && (
            <path
              d="M123 52C123 52 114 45.8 114 40.3C114 37.3 116.4 35 119.3 35C121.1 35 122.4 36 123 37.4C123.6 36 124.9 35 126.7 35C129.6 35 132 37.3 132 40.3C132 45.8 123 52 123 52Z"
              fill="url(#robot-heart)"
              stroke="#0B1F3A"
              strokeWidth="2"
              className={activeExpression === "carino" ? "animate-emma-sparkle" : undefined}
            />
          )}
        </svg>
      </div>
    </div>
  );
}

function GoldStarBadge() {
  return (
    <svg
      viewBox="0 0 36 36"
      className="pointer-events-none absolute -top-4 left-1/2 h-8 w-8 -translate-x-1/2 drop-shadow-[0_1px_1px_rgba(11,31,58,0.25)]"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M18 2.5L22.4 11.4L32.2 12.8L25.1 19.7L26.8 29.5L18 24.9L9.2 29.5L10.9 19.7L3.8 12.8L13.6 11.4L18 2.5Z"
        fill="#FACC15"
        stroke="#B45309"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <path
        d="M18 5.4L21.3 12.1L28.7 13.2L23.3 18.4L24.6 25.8L18 22.3"
        fill="#FDE047"
        opacity="0.65"
      />
    </svg>
  );
}

function ChatBubbleIcon() {
  return (
    <svg viewBox="0 0 48 48" className="h-10 w-10 sm:h-11 sm:w-11" fill="none" aria-hidden="true">
      <path
        d="M24 9C13.5 9 5 15.8 5 24.2C5 28.9 7.6 33.1 11.7 35.9L9.6 41.2L16.3 38.4C18.7 39.1 21.3 39.4 24 39.4C34.5 39.4 43 32.6 43 24.2C43 15.8 34.5 9 24 9Z"
        fill="#EFF6FF"
        stroke="#0B1F3A"
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      <circle cx="17.5" cy="24" r="2" fill="#0B1F3A" />
      <circle cx="24" cy="24" r="2" fill="#0B1F3A" />
      <circle cx="30.5" cy="24" r="2" fill="#0B1F3A" />
    </svg>
  );
}

function BreathingIcon() {
  return (
    <svg viewBox="0 0 48 48" className="h-10 w-10 sm:h-11 sm:w-11" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id="breath-face-grad" x1="8" y1="6" x2="28" y2="42" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#60A5FA" />
          <stop offset="100%" stopColor="#2563EB" />
        </linearGradient>
        <linearGradient id="breath-cloud-grad" x1="25" y1="22" x2="43" y2="38" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#7DD3FC" />
          <stop offset="100%" stopColor="#0284C7" />
        </linearGradient>
      </defs>
      <path
        d="M11 8H20C22.5 8 24.5 10 24.5 12.5V18L27.5 23C28 23.8 27.6 24.8 26.7 25.1L24.5 25.8V28.5C24.5 29.8 25.5 30.8 26 31.5C26.5 32.2 25.9 33.2 24.8 33.5V37.5C24.8 39.4 23.2 41 21.3 41H11C9.3 41 8 39.7 8 38V11C8 9.3 9.3 8 11 8Z"
        fill="url(#breath-face-grad)"
      />
      <path d="M18.5 18.5C19.5 17.8 21 17.8 22 18.5" stroke="#BFDBFE" strokeWidth="1.8" strokeLinecap="round" />
      <path
        d="M27.5 30.5H32C33.5 28.2 36.6 28 38.6 29.8C40.6 31.6 40.3 34.8 38.1 36.2C39.2 38.2 37.6 40.5 35.4 40.2C33.7 40 32.5 38.8 32.2 37.2C30.4 37.1 28.9 35.8 28.7 34H27.5C26.7 34 26 33.3 26 32.2C26 31.2 26.7 30.5 27.5 30.5Z"
        fill="url(#breath-cloud-grad)"
      />
    </svg>
  );
}

function CalendarDayIcon() {
  return (
    <svg viewBox="0 0 48 48" className="h-10 w-10 sm:h-11 sm:w-11" fill="none" aria-hidden="true">
      <rect x="8" y="9" width="32" height="31" rx="5" fill="#FFFFFF" stroke="#0B1F3A" strokeWidth="2" />
      <path d="M8 14C8 11.2 10.2 9 13 9H35C37.8 9 40 11.2 40 14V18H8V14Z" fill="#DC2626" />
      <rect x="14" y="6" width="3" height="6" rx="1.5" fill="#0B1F3A" />
      <rect x="31" y="6" width="3" height="6" rx="1.5" fill="#0B1F3A" />
      <text
        x="24"
        y="34"
        textAnchor="middle"
        fill="#0B1F3A"
        fontSize="14"
        fontWeight="800"
        fontFamily="sans-serif"
      >
        17
      </text>
    </svg>
  );
}

function HelplinePhoneIcon() {
  return (
    <svg viewBox="0 0 48 48" className="h-10 w-10 sm:h-11 sm:w-11" fill="none" aria-hidden="true">
      <path
        d="M15.4 10.5C16.7 9.8 18.3 10.2 19.2 11.4L21.9 15.1C22.7 16.2 22.6 17.7 21.7 18.7L19.6 20.8C21.1 23.8 24.2 26.9 27.2 28.4L29.3 26.3C30.3 25.4 31.8 25.3 32.9 26.1L36.6 28.8C37.8 29.7 38.2 31.3 37.5 32.6L35.9 35.6C34.9 37.5 32.7 38.4 30.6 37.9C20.9 35.4 12.6 27.1 10.1 17.4C9.6 15.3 10.5 13.1 12.4 12.1L15.4 10.5Z"
        fill="#163F7A"
      />
    </svg>
  );
}

export function HeroOverview({ onNavigate }: HeroOverviewProps) {
  const [expressionIndex, setExpressionIndex] = useState(0);
  const [isDizzy, setIsDizzy] = useState(false);
  const [popTick, setPopTick] = useState(0);
  const dizzyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (dizzyTimerRef.current !== null) {
        window.clearTimeout(dizzyTimerRef.current);
      }
    };
  }, []);

  function handleTriggerDizzy() {
    setIsDizzy(true);
    if (dizzyTimerRef.current !== null) {
      window.clearTimeout(dizzyTimerRef.current);
    }
    dizzyTimerRef.current = window.setTimeout(() => {
      setIsDizzy(false);
      dizzyTimerRef.current = null;
    }, 3200);
  }

  const currentExpression = MASCOT_SEQUENCE[expressionIndex];
  const currentAriaLabel = isDizzy
    ? MASCOT_ARIA_LABELS.mareado
    : MASCOT_ARIA_LABELS[currentExpression];

  function handleMascotTap() {
    if (dizzyTimerRef.current !== null) {
      window.clearTimeout(dizzyTimerRef.current);
      dizzyTimerRef.current = null;
    }
    setIsDizzy(false);
    setExpressionIndex((prev) => (prev + 1) % MASCOT_SEQUENCE.length);
    setPopTick((prev) => prev + 1);
  }

  return (
    <div className="space-y-10 pb-12">
      {/* Main Hero & 2x2 Action Cards */}
      <section className="relative mx-auto max-w-4xl px-4 pt-6 sm:px-6 sm:pt-8">
        {/* Top-Right Interactive EMMA Mascot (no text below, blinks, tracks mouse & gets dizzy on circles) */}
        <button
          type="button"
          onClick={handleMascotTap}
          aria-label={`${currentAriaLabel}. Presiona para cambiar expresión`}
          className="group absolute right-2 top-3 z-10 flex items-center justify-center rounded-2xl p-1 transition-transform hover:scale-105 active:scale-95 focus-visible:outline-2 focus-visible:outline-[#0B1F3A] sm:right-6 sm:top-5"
        >
          <AnimatedRobotMascot
            expression={currentExpression}
            isDizzy={isDizzy}
            onTriggerDizzy={handleTriggerDizzy}
            popTick={popTick}
          />
        </button>

        {/* Centered Emblem + Title + Subtitle */}
        <div className="flex flex-col items-center text-center">
          <div className="flex h-32 w-32 items-center justify-center overflow-hidden rounded-full border-[2.5px] border-[#0B1F3A] bg-[#D9F4FE] shadow-[0_6px_18px_rgba(11,31,58,0.12)] sm:h-36 sm:w-36">
            <img
              src="/assets/aistudio/Emblema_de_coraz_n_y_mente_cu_dada_49e1b62e.png"
              alt="Logo EMMA Apoyo Emocional"
              className="h-full w-full object-cover"
            />
          </div>

          <h2 className="mt-3 font-display text-2xl font-extrabold tracking-tight text-[#0B1F3A] sm:text-3xl">
            EMMA
          </h2>
          <p className="mt-0.5 text-sm font-medium text-[#0B1F3A] sm:text-base">
            Apoyo Emocional · CBTIS 304
          </p>
        </div>

        {/* Left-Aligned Hero Copy */}
        <div className="mt-7 text-left">
          <p className="text-sm font-bold text-[#0B1F3A] sm:text-base">
            Plantel CBTIS 304 · Espacio 100% anónimo · Disponible 24/7
          </p>

          <h1 className="mt-2 font-display text-[1.75rem] font-extrabold leading-[1.14] tracking-tight text-[#0B1F3A] [text-wrap:balance] sm:text-[2.35rem]">
            Un lugar seguro para escuchar lo que sientes, sin juicios y sin exponer tu identidad
          </h1>

          <p className="mt-3 text-base leading-relaxed text-[#0B1F3A] sm:text-lg">
            EMMA acompaña a las y los estudiantes del CBTIS 304 con primeros auxilios
            emocionales inmediatos, orientación honesta para aprovechar las citas con la
            psicóloga escolar y acceso directo a líneas profesionales de ayuda.
          </p>
        </div>

        {/* 2x2 Tilted Action Cards (even on mobile screens, matching reference video) */}
        <div className="mt-9 grid grid-cols-2 gap-3.5 sm:gap-7">
          <button
            type="button"
            onClick={() => onNavigate("chat")}
            className="group relative flex flex-col items-center rounded-2xl border-2 border-[#0B1F3A] bg-[#E3F5FC] px-3.5 pb-5 pt-7 text-center shadow-[4px_4px_0px_#0B1F3A] -rotate-[1deg] transition-transform duration-200 hover:rotate-0 hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#0B1F3A] sm:px-6 sm:pb-7 sm:pt-9"
          >
            <GoldStarBadge />
            <ChatBubbleIcon />
            <h3 className="mt-2.5 font-display text-base font-extrabold text-[#0B1F3A] sm:text-xl">
              Chatbot EMMA
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-[#0B1F3A] sm:text-[0.95rem]">
              Desahógate sin miedo y recibe orientación inicial según cómo te sientes hoy.
            </p>
          </button>

          <button
            type="button"
            onClick={() => onNavigate("auxilios")}
            className="group relative flex flex-col items-center rounded-2xl border-2 border-[#0B1F3A] bg-[#E3F5FC] px-3.5 pb-5 pt-7 text-center shadow-[4px_4px_0px_#0B1F3A] rotate-[1deg] transition-transform duration-200 hover:rotate-0 hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#0B1F3A] sm:px-6 sm:pb-7 sm:pt-9"
          >
            <GoldStarBadge />
            <BreathingIcon />
            <h3 className="mt-2.5 font-display text-base font-extrabold text-[#0B1F3A] sm:text-xl">
              Primeros auxilios
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-[#0B1F3A] sm:text-[0.95rem]">
              Respiración guiada, anclaje 5-4-3-2-1 y guía práctica para ansiedad o estrés.
            </p>
          </button>

          <button
            type="button"
            onClick={() => onNavigate("citas")}
            className="group relative flex flex-col items-center rounded-2xl border-2 border-[#0B1F3A] bg-[#E3F5FC] px-3.5 pb-5 pt-7 text-center shadow-[4px_4px_0px_#0B1F3A] -rotate-[0.75deg] transition-transform duration-200 hover:rotate-0 hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#0B1F3A] sm:px-6 sm:pb-7 sm:pt-9"
          >
            <GoldStarBadge />
            <CalendarDayIcon />
            <h3 className="mt-2.5 font-display text-base font-extrabold text-[#0B1F3A] sm:text-xl">
              Citas CBTIS 304
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-[#0B1F3A] sm:text-[0.95rem]">
              Organiza tu cita con la psicóloga escolar y elige horarios reales.
            </p>
          </button>

          <button
            type="button"
            onClick={() => onNavigate("ayuda")}
            className="group relative flex flex-col items-center rounded-2xl border-2 border-[#0B1F3A] bg-[#E3F5FC] px-3.5 pb-5 pt-7 text-center shadow-[4px_4px_0px_#0B1F3A] rotate-[0.75deg] transition-transform duration-200 hover:rotate-0 hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#0B1F3A] sm:px-6 sm:pb-7 sm:pt-9"
          >
            <GoldStarBadge />
            <HelplinePhoneIcon />
            <h3 className="mt-2.5 font-display text-base font-extrabold text-[#0B1F3A] sm:text-xl">
              Líneas de ayuda
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-[#0B1F3A] sm:text-[0.95rem]">
              Números de atención psicológica y de crisis 24/7.
            </p>
          </button>
        </div>

        {/* Dark Royal-Blue Student Privacy Commitment Card (from video 00:03–00:04) */}
        <div className="mt-8 rounded-3xl bg-[#163F7A] p-6 text-white shadow-md sm:p-8">
          <p className="text-xs font-semibold text-[#BAE6FD] sm:text-sm">
            Compromiso de privacidad estudiantil
          </p>
          <h2 className="mt-2 font-display text-2xl font-extrabold leading-snug text-white sm:text-3xl">
            Tus compañeros nunca sabrán que pediste apoyo
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-[#DCE9FA] sm:text-base">
            El chat no guarda tu identidad y las citas funcionan con tu No. de control, que solo
            tú y el área de psicología del plantel pueden consultar.
          </p>

          <div className="mt-6 grid grid-cols-2 gap-4 border-t border-white/20 pt-5">
            <div>
              <p className="text-xs text-[#BAE6FD]">Orientación inmediata</p>
              <p className="mt-1 font-display text-base font-bold text-white sm:text-lg">
                24 horas · 7 días
              </p>
            </div>
            <div>
              <p className="text-xs text-[#BAE6FD]">Identidad en citas</p>
              <p className="mt-1 font-display text-base font-bold text-white sm:text-lg">
                No. de control
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Qué significa EMMA & Acronym 2x2 Cards directly on #B7CCEC (from video 00:04–00:06) */}
      <section className="mx-auto max-w-4xl px-4 sm:px-6">
        <p className="text-sm font-bold text-[#0B1F3A]">
          Qué significa EMMA en psicología escolar
        </p>
        <h2 className="mt-1.5 font-display text-2xl font-extrabold leading-tight text-[#0B1F3A] [text-wrap:balance] sm:text-3xl">
          Una herramienta que complementa y cuida el tiempo de nuestra psicóloga
        </h2>
        <p className="mt-3 text-sm leading-relaxed text-[#132A4A] sm:text-base">
          En nuestro plantel observamos que muchas citas se ocupaban sin necesidad real,
          dejando sin espacio a estudiantes con dificultades genuinas. EMMA orienta antes de
          agendar y acompaña a quienes aún no se sienten listos para hablar cara a cara.
        </p>

        <div className="mt-6 grid grid-cols-2 gap-3.5 sm:gap-5">
          {EMMA_ACRONYM.map((item, idx) => (
            <div
              key={`${item.letter}-${idx}`}
              className="rounded-3xl bg-[#EFF6FF] p-4 shadow-xs sm:p-6"
            >
              <p className="font-display text-2xl font-extrabold text-[#0B1F3A]">
                {item.letter}
              </p>
              <h3 className="mt-1 font-display text-sm font-extrabold text-[#0B1F3A] sm:text-base">
                {item.title}
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-[#132A4A] sm:text-sm">
                {item.description}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Clean QR & Survey Invite Card */}
      <section className="mx-auto max-w-4xl px-4 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-3xl bg-[#EFF6FF] p-6 shadow-xs sm:p-7">
          <div className="max-w-xl">
            <h2 className="font-display text-lg font-extrabold text-[#0B1F3A] sm:text-xl">
              Código QR del plantel y encuesta anónima
            </h2>
            <p className="mt-1 text-sm leading-relaxed text-[#132A4A]">
              Comparte EMMA con tus compañeros o responde la encuesta rápida para seguir mejorando
              el espacio.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate("ayuda")}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-2xl bg-[#163F7A] px-4 py-2.5 text-sm font-bold text-white transition-colors hover:bg-[#0F2D59] whitespace-nowrap"
          >
            <QrCode className="h-4 w-4" aria-hidden="true" />
            <span>Ver QR y encuestas</span>
          </button>
        </div>
      </section>
    </div>
  );
}
