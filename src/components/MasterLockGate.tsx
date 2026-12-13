'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '@/utils/supabase/client';
import {
  type ClientGateStatus,
  fetchGateStatus,
  wipeLocalAppData,
} from '@/utils/masterLock';

const POLL_INTERVAL_MS = 12000;

export default function MasterLockGate({
  children,
}: {
  children: React.ReactNode;
}): React.ReactElement {
  const [status, setStatus] = useState<ClientGateStatus>('checking');
  const checkSeqRef = useRef(0);
  const wipedRef = useRef(false);
  const originalTitleRef = useRef<string | null>(null);

  const verify = useCallback(async () => {
    const seq = ++checkSeqRef.current;

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setStatus('offline');
      return;
    }

    const nextStatus = await fetchGateStatus();
    if (seq !== checkSeqRef.current) {
      return;
    }

    if (nextStatus === 'live') {
      wipedRef.current = false;
      setStatus('live');
      return;
    }

    if (nextStatus === 'locked') {
      setStatus('locked');
      if (!wipedRef.current) {
        wipedRef.current = true;
        void wipeLocalAppData({
          signOutLocal: () => supabase.auth.signOut({ scope: 'local' }),
        });
      }
      return;
    }

    setStatus('offline');
  }, []);

  useEffect(() => {
    if (typeof document !== 'undefined' && originalTitleRef.current === null) {
      originalTitleRef.current = document.title;
    }

    const initialTimer = window.setTimeout(() => {
      void verify();
    }, 0);

    const handleFocus = () => {
      void verify();
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void verify();
      }
    };

    const handleOnline = () => {
      void verify();
    };

    const handleOffline = () => {
      ++checkSeqRef.current;
      setStatus('offline');
    };

    window.addEventListener('focus', handleFocus);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void verify();
      }
    }, POLL_INTERVAL_MS);

    return () => {
      window.clearTimeout(initialTimer);
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.clearInterval(intervalId);
    };
  }, [verify]);

  useEffect(() => {
    if (typeof document === 'undefined') {
      return;
    }

    if (status === 'locked') {
      document.title = '404 Not Found';
    } else if (status === 'offline') {
      document.title = typeof window !== 'undefined' ? window.location.host : 'Offline';
    } else if (status === 'live' && originalTitleRef.current !== null) {
      document.title = originalTitleRef.current;
    }
  }, [status]);

  if (status === 'checking') {
    return (
      <div
        aria-hidden="true"
        className="fixed inset-0 min-h-screen w-full"
        style={{ backgroundColor: '#ffffff' }}
      />
    );
  }

  if (status === 'locked') {
    return (
      <main
        className="min-h-screen w-full flex flex-col items-center justify-center px-6 py-12 font-sans"
        style={{ backgroundColor: '#ffffff', color: '#111827' }}
      >
        <div className="w-full max-w-md text-center">
          <h1 className="text-2xl font-semibold tracking-tight text-neutral-900">
            404 Not Found
          </h1>
          <hr className="my-4 border-neutral-200" />
          <p className="text-sm text-neutral-600">
            The requested resource could not be found on this server.
          </p>
        </div>
      </main>
    );
  }

  if (status === 'offline') {
    const host =
      typeof window !== 'undefined' && window.location.host
        ? window.location.host
        : 'this site';

    return (
      <main
        className="min-h-screen w-full flex items-center justify-center px-6 py-12 font-sans"
        style={{ backgroundColor: '#ffffff', color: '#202124' }}
      >
        <div className="w-full max-w-[540px] space-y-5 text-left">
          <svg
            width="48"
            height="48"
            viewBox="0 0 48 48"
            fill="none"
            aria-hidden="true"
            className="text-neutral-500"
          >
            <path
              d="M14 8H28L36 16V40C36 41.1046 35.1046 42 34 42H14C12.8954 42 12 41.1046 12 40V10C12 8.89543 12.8954 8 14 8Z"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinejoin="round"
            />
            <path
              d="M28 8V16H36"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinejoin="round"
            />
            <path
              d="M19 25H21.5M26.5 25H29"
              stroke="currentColor"
              strokeWidth="2.4"
              strokeLinecap="round"
            />
            <path
              d="M19.5 33C21.2 31.3 26.8 31.3 28.5 33"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
            />
          </svg>

          <div className="space-y-3">
            <h1 className="text-[24px] font-medium leading-snug text-[#202124]">
              This site can’t be reached
            </h1>
            <p className="text-[15px] text-[#5f6368] leading-relaxed">
              <span className="font-medium">{host}</span> is currently unreachable.
            </p>
            <div className="text-[14px] text-[#5f6368] space-y-1.5">
              <p>Try:</p>
              <ul className="list-disc pl-6 space-y-1">
                <li>Checking the network cables, modem, and router</li>
                <li>Reconnecting to Wi-Fi</li>
              </ul>
            </div>
            <p className="pt-2 text-[12px] tracking-wide text-[#5f6368] font-mono">
              ERR_INTERNET_DISCONNECTED
            </p>
          </div>
        </div>
      </main>
    );
  }

  return <>{children}</>;
}
