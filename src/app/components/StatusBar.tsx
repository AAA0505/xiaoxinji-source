import React, { useEffect, useState } from "react";
import { Wifi, Battery, Signal } from "lucide-react";

export const StatusBar: React.FC = () => {
  const [time, setTime] = useState("");

  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      setTime(
        now.toLocaleTimeString("en-US", {
          hour: "numeric",
          minute: "2-digit",
          hour12: false,
        })
      );
    };
    updateTime();
    const interval = setInterval(updateTime, 1000);
    return () => clearInterval(interval);
  }, []);

  return (
    <div className="w-full h-[47px] flex justify-between items-end px-7 pb-2 text-gray-900 font-semibold text-[15px] z-50 mix-blend-darken">
      <div className="w-[50px] flex justify-center">
        <span className="tracking-wide">{time}</span>
      </div>
      <div className="flex items-center gap-1.5">
        <Signal size={16} className="fill-current text-gray-900" />
        <Wifi size={16} className="text-gray-900" />
        <div className="relative text-gray-900">
          <Battery size={22} className="text-gray-900" />
          <div className="absolute top-1/2 right-[3px] -translate-y-1/2 w-[12px] h-[6px] bg-current rounded-[1px]" />
        </div>
      </div>
    </div>
  );
};
