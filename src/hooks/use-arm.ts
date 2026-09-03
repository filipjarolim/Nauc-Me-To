import { useEffect, useRef, useState } from "react";

export function useArm(ms = 2800) {
  const [armed, setArmed] = useState(false);
  const timer = useRef<number | null>(null);

  function reset() {
    setArmed(false);
    if (timer.current) {
      window.clearTimeout(timer.current);
      timer.current = null;
    }
  }

  function arm() {
    setArmed(true);
    if (timer.current) {
      window.clearTimeout(timer.current);
    }
    timer.current = window.setTimeout(() => {
      setArmed(false);
      timer.current = null;
    }, ms);
  }

  useEffect(() => () => reset(), []);

  return { armed, arm, reset };
}
