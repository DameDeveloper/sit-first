import { useInView } from 'framer-motion';
import { useEffect, useRef, useState } from 'react';

/** 화면에 들어오기 전까지 waiting이다. 스크립트가 없거나 늦어도 끝난 모습이 보이도록 처음에는 기다리지 않는다. */
export function useReveal<T extends Element>() {
  const ref = useRef<T>(null);
  const seen = useInView(ref, { once: true, amount: 0.3 });
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  return { ref, waiting: ready && !seen };
}
