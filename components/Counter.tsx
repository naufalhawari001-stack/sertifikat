"use client";

import { useEffect, useState, useRef } from "react";

interface CounterProps {
  end: number;
  duration?: number;
  suffix?: string;
  prefix?: string;
}

export default function Counter({ end, duration = 2000, suffix = "", prefix = "" }: CounterProps) {
  const [count, setCount] = useState(0);
  const ref = useRef<HTMLSpanElement>(null);
  const hasAnimated = useRef(false);

  const [customEnd,setCustomEnd]=useState<number|null>(null);
  useEffect(()=>{
    const el=ref.current;if(!el)return;
    const read=()=>{const raw=el.getAttribute("data-cms-count");if(raw&&/^\d{1,9}$/.test(raw)&&Number(raw)<=100000000)setCustomEnd(Number(raw));else setCustomEnd(null);};
    const observer=new MutationObserver(read);observer.observe(el,{attributes:true,attributeFilter:["data-cms-count"]});read();return()=>observer.disconnect();
  },[]);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting && !hasAnimated.current) {
          hasAnimated.current = true;
          
          let startTimestamp: number | null = null;
          const step = (timestamp: number) => {
            if (!startTimestamp) startTimestamp = timestamp;
            const progress = Math.min((timestamp - startTimestamp) / duration, 1);
            
            setCount(Math.floor(progress * end));
            
            if (progress < 1) {
              window.requestAnimationFrame(step);
            }
          };
          
          window.requestAnimationFrame(step);
        }
      },
      { threshold: 0.5 } // Mulai saat 50% terlihat
    );

    observer.observe(element);

    return () => {
      observer.unobserve(element);
    };
  }, [end, duration]);

  return <span ref={ref} data-original-count={end} data-count-prefix={prefix} data-count-suffix={suffix}>{prefix}{customEnd??count}{suffix}</span>;
}
