'use client';

import { animate, motion, MotionConfig } from 'framer-motion';
import { ChevronDown } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { BRAND } from '@/lib/meta';

export interface Section {
  id: string;
  name: string;
}

/**
 * 늘 붙어 있고, 내리면 얇아진다. 자리 높이는 바꾸지 않아 본문이 밀리지 않는다.
 * 좁은 화면에서는 품목과 구역을 단추 하나(label) 아래로 접는다.
 */
export function Header({ label, items, sections, action }: { label: string; items: ReactNode; sections: Section[]; action: ReactNode }) {
  const [thin, setThin] = useState(false);
  const [here, setHere] = useState(sections[0]?.id);
  const [open, setOpen] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let last: string | undefined;
    const follow = (event?: Event) => {
      setThin(scrollY >= 64);
      if (sections.length === 0) return;
      const passed = sections.filter(({ id }) => (document.getElementById(id)?.getBoundingClientRect().top ?? Infinity) <= innerHeight * 0.3);
      const atEnd = innerHeight + scrollY >= document.documentElement.scrollHeight - 2;
      const now = atEnd ? sections.at(-1)?.id : passed.at(-1)?.id;
      setHere(now ?? sections[0]?.id);
      // 테스트를 여는 주소(#test, #ask=)와 공유 링크(#mine=)는 건드리지 않는다.
      if (event && now !== last && !/^#(test(=|$)|mine=|ask=)/.test(location.hash)) {
        history.replaceState(history.state, '', location.pathname + location.search + (now ? `#${now}` : ''));
      }
      last = now;
    };
    const scrolled = (event: Event) => {
      setOpen(false);
      follow(event);
    };
    follow();
    addEventListener('scroll', scrolled, { passive: true });
    addEventListener('resize', scrolled);
    return () => {
      removeEventListener('scroll', scrolled);
      removeEventListener('resize', scrolled);
    };
  }, [sections]);

  // 단추를 눌러도 초점이 가지 않는 브라우저가 있어 문서에서 듣는다.
  useEffect(() => {
    if (!open) return;
    if (menu.current && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      animate(menu.current, { opacity: [0, 1], y: [-8, 0] }, { duration: 0.18 });
    }
    const away = (event: Event) => {
      if (event instanceof KeyboardEvent ? event.key !== 'Escape' : (event.target as Element).closest('.top')) return;
      setOpen(false);
      if (event instanceof KeyboardEvent) toggle.current?.focus();
    };
    document.addEventListener('keydown', away);
    document.addEventListener('click', away);
    return () => {
      document.removeEventListener('keydown', away);
      document.removeEventListener('click', away);
    };
  }, [open]);

  return (
    <header
      className="top"
      data-thin={thin || undefined}
      onBlur={(event) => {
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
    >
      <a href="#content" className="skip">
        본문으로 건너뛰기
      </a>
      <p className="brand">
        <Link href="/">{BRAND}</Link>
      </p>
      <button ref={toggle} type="button" className="menu-toggle" aria-expanded={open} aria-controls="menu" onClick={() => setOpen(!open)}>
        {label}
        <span className="sr"> 메뉴</span>
        <ChevronDown size={16} aria-hidden="true" />
      </button>
      <div
        ref={menu}
        id="menu"
        className="menu"
        data-open={open || undefined}
        onClick={(event) => {
          if ((event.target as Element).closest('a')) setOpen(false);
        }}
      >
        <nav aria-label="품목" className="items">
          {items}
        </nav>
        {sections.length > 0 && (
          <MotionConfig reducedMotion="user">
            {/* layoutRoot: 머리말은 붙어 있으므로, 스크롤한 만큼 밑줄이 날아오지 않게 한다. */}
            <motion.nav layoutRoot aria-label="이 페이지의 구역" className="sections">
              {sections.map(({ id, name }) => (
                <a key={id} href={`#${id}`} aria-current={id === here ? 'location' : undefined}>
                  <span>
                    {name}
                    {id === here && (
                      <motion.i layoutId="here" layoutDependency={here} transition={{ type: 'spring', stiffness: 420, damping: 38 }} />
                    )}
                  </span>
                </a>
              ))}
            </motion.nav>
          </MotionConfig>
        )}
      </div>
      {action}
    </header>
  );
}
