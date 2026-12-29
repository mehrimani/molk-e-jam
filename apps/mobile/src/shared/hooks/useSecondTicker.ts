import { useEffect, useState } from 'react';

export function useSecondTicker(resetKey: string | number | undefined): number {
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    setElapsed(0);
    const id = setInterval(() => {
      setElapsed((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(id);
  }, [resetKey]);

  return elapsed;
}
