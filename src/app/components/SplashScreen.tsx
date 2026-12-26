import React, { useEffect, useRef, useState } from "react";

interface SplashScreenProps {
  onFinished: () => void;
}

export const SplashScreen: React.FC<SplashScreenProps> = ({ onFinished }) => {
  const [exiting, setExiting] = useState(false);
  const progressRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const progress = progressRef.current;
    if (!progress) return;

    const handleAnimationEnd = () => {
      setExiting(true);
      // Wait for exit animation to finish before notifying parent
      setTimeout(() => {
        onFinished();
      }, 1200);
    };

    progress.addEventListener("animationend", handleAnimationEnd);

    // Safety timeout - force finish after 6s
    const safetyTimer = setTimeout(() => {
      if (!exiting) {
        setExiting(true);
        setTimeout(() => onFinished(), 300);
      }
    }, 6000);

    return () => {
      progress.removeEventListener("animationend", handleAnimationEnd);
      clearTimeout(safetyTimer);
    };
  }, []);

  return (
    <div
      ref={containerRef}
      className="splash-container"
      style={{
        position: "fixed",
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        width: "100%",
        height: "100%",
        minHeight: "100dvh",
        zIndex: 99999,
        backgroundColor: "#050505",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        alignItems: "center",
        perspective: "1000px",
        transition: "transform 1.2s cubic-bezier(0.76, 0, 0.24, 1), opacity 1s ease",
        transform: exiting ? "translateY(-100%)" : "translateY(0)",
        opacity: 1,
        WebkitOverflowScrolling: "touch",
      }}
    >
      {/* Noise overlay */}
      <div
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          width: "100%",
          height: "100%",
          opacity: 0.07,
          zIndex: 1,
          backgroundImage: `url("data:image/svg+xml,%3Csvg viewBox='0 0 200 200' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='noiseFilter'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.65' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23noiseFilter)'/%3E%3C/svg%3E")`,
          pointerEvents: "none",
        }}
      />

      {/* Ambient light */}
      <div
        className="splash-ambient"
        style={{
          position: "absolute",
          width: "120%",
          height: "120%",
          background: "radial-gradient(circle at 50% 50%, rgba(255,255,255,0.08), transparent 60%)",
          top: "-10%",
          left: "-10%",
          zIndex: 0,
          pointerEvents: "none",
        }}
      />

      {/* Content */}
      <div
        style={{
          position: "relative",
          zIndex: 10,
          textAlign: "center",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
        }}
      >
        {/* Signature SVG */}
        <svg
          className="splash-signature-svg"
          viewBox="0 0 200 120"
          style={{
            width: "180px",
            height: "120px",
            marginBottom: "30px",
            overflow: "visible",
          }}
        >
          <path
            className="splash-signature-path"
            d="M40,60 C40,60 60,20 90,20 C120,20 120,100 150,100 C180,100 190,60 190,60"
          />
          <path
            className="splash-signature-path splash-signature-path-2"
            d="M70,80 C70,80 90,100 110,100"
          />
        </svg>

        {/* Main title */}
        <h1 className="splash-main-title">
          조심기<span style={{ fontStyle: "italic", color: "rgba(255,255,255,0.8)" }}>.</span>
        </h1>

        {/* Subtitle */}
        <p className="splash-sub-title">
          小 心 机
        </p>
      </div>

      {/* Progress line */}
      <div
        style={{
          position: "absolute",
          bottom: "60px",
          width: "120px",
          height: "1px",
          background: "rgba(255,255,255,0.1)",
          overflow: "hidden",
          zIndex: 10,
        }}
      >
        <div
          ref={progressRef}
          className="splash-progress-line"
          style={{
            width: "100%",
            height: "100%",
            background: "#fff",
            transform: "translateX(-100%)",
          }}
        />
      </div>

      {/* Inline Styles for Animations */}
      <style>{`
        .splash-ambient {
          animation: splash-breathe 6s infinite ease-in-out alternate;
        }

        .splash-signature-path {
          fill: none;
          stroke: #fff;
          stroke-width: 1.5;
          stroke-linecap: round;
          stroke-linejoin: round;
          stroke-dasharray: 450;
          stroke-dashoffset: 450;
          animation: splash-draw-line 2.5s cubic-bezier(0.25, 0.46, 0.45, 0.94) forwards;
          animation-delay: 0.5s;
          filter: drop-shadow(0 0 8px rgba(255,255,255,0.5));
        }

        .splash-signature-path-2 {
          animation-delay: 1.2s;
          stroke-width: 0.5;
          stroke-dasharray: 100;
          stroke-dashoffset: 100;
        }

        .splash-main-title {
          font-family: 'Playfair Display', serif;
          font-size: 3.5rem;
          font-weight: 400;
          letter-spacing: 4px;
          color: #fff;
          margin-bottom: 10px;
          opacity: 0;
          filter: blur(15px);
          transform: scale(1.1);
          animation: splash-cinematic-focus 2s cubic-bezier(0.16, 1, 0.3, 1) forwards;
          animation-delay: 1.8s;
          line-height: 1.2;
        }

        .splash-sub-title {
          font-family: 'Montserrat', sans-serif;
          font-size: 0.7rem;
          text-transform: uppercase;
          letter-spacing: 6px;
          color: rgba(255, 255, 255, 0.5);
          opacity: 0;
          transform: translateY(10px);
          animation: splash-fade-up 1.5s ease-out forwards;
          animation-delay: 2.5s;
          line-height: 1.5;
          font-weight: 300;
        }

        .splash-progress-line {
          animation: splash-progress-slide 4.5s linear forwards;
        }

        @keyframes splash-breathe {
          0% { transform: scale(1); opacity: 0.5; }
          100% { transform: scale(1.1); opacity: 0.8; }
        }

        @keyframes splash-draw-line {
          to { stroke-dashoffset: 0; }
        }

        @keyframes splash-cinematic-focus {
          0% {
            opacity: 0;
            filter: blur(20px);
            transform: scale(1.15) translateY(10px);
          }
          100% {
            opacity: 1;
            filter: blur(0px);
            transform: scale(1) translateY(0);
          }
        }

        @keyframes splash-fade-up {
          to { opacity: 1; transform: translateY(0); }
        }

        @keyframes splash-progress-slide {
          0% { transform: translateX(-100%); }
          100% { transform: translateX(0%); }
        }
      `}</style>
    </div>
  );
};