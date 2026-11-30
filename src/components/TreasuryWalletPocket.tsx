'use client';

import React, { useState } from 'react';
import { WalletType } from '@/context/WalletContext';
import styles from './TreasuryWalletPocket.module.css';

interface TreasuryWalletPocketProps {
  balances: Record<WalletType, number>;
  totalTreasuryBalance: number;
  selectedWalletFilter: 'all' | WalletType;
  onSelectWallet: (wallet: 'all' | WalletType) => void;
  canViewTreasury: boolean;
  canViewCashBox: boolean;
  canViewBanks: boolean;
  formatCurrency: (amount: number) => string;
}

interface PocketCardDef {
  id: WalletType;
  title: React.ReactNode;
  label: string;
  value: string;
  maskedDigits: string;
  slotClass: string;
  dataAction: string;
  visible: boolean;
}

export default function TreasuryWalletPocket({
  balances,
  totalTreasuryBalance,
  selectedWalletFilter,
  onSelectWallet,
  canViewTreasury,
  canViewCashBox,
  canViewBanks,
  formatCurrency,
}: TreasuryWalletPocketProps) {
  const [isWalletOpen, setIsWalletOpen] = useState(false);

  const cards: PocketCardDef[] = [
    {
      id: 'cash_in_hand',
      title: 'Cash Box',
      label: 'Safe #01',
      value: 'PHYSICAL CASH DRAWER',
      maskedDigits: '**** SAFE',
      slotClass: styles.cashSlot,
      dataAction: 'treasury:view_cash_box',
      visible: canViewCashBox,
    },
    {
      id: 'kishor_bank',
      title: 'Dr. Kishor',
      label: 'Collections',
      value: 'PRIMARY UPI',
      maskedDigits: '**** 4192',
      slotClass: styles.kishorSlot,
      dataAction: 'treasury:view_banks',
      visible: canViewBanks,
    },
    {
      id: 'dad_bank',
      title: 'Dad Bank',
      label: 'Disbursal',
      value: 'ANBAZHAKAN (DAD)',
      maskedDigits: '**** 8821',
      slotClass: styles.dadSlot,
      dataAction: 'treasury:view_banks',
      visible: canViewBanks,
    },
    {
      id: 'mom_bank',
      title: (
        <>
          Mom <b style={{ color: '#0079C1' }}>Bank</b>
        </>
      ),
      label: 'Reserve',
      value: 'PARIMALAM (MOM)',
      maskedDigits: '**** 3094',
      slotClass: styles.momSlot,
      dataAction: 'treasury:view_banks',
      visible: canViewBanks,
    },
  ];

  const visibleCards = cards.filter((c) => c.visible);

  if (visibleCards.length === 0) {
    return null;
  }

  const handleWalletToggle = () => {
    setIsWalletOpen((prev) => !prev);
  };

  const handleCardClick = (e: React.MouseEvent, cardId: WalletType) => {
    e.stopPropagation();
    if (!isWalletOpen) {
      setIsWalletOpen(true);
    }
    onSelectWallet(selectedWalletFilter === cardId ? 'all' : cardId);
  };

  return (
    <div className={styles.container}>
      <div
        className={`${styles.wallet} ${isWalletOpen ? styles.walletOpen : ''}`}
        onClick={handleWalletToggle}
        role="group"
        aria-label="Interactive Treasury Wallet Stack"
      >
        <div className={styles.walletBack} />

        {visibleCards.map((card) => {
          const isSelected = selectedWalletFilter === card.id;
          return (
            <div
              key={card.id}
              data-action={card.dataAction}
              onClick={(e) => handleCardClick(e, card.id)}
              className={`${styles.card} ${card.slotClass} ${
                isSelected ? styles.cardSelected : ''
              }`}
              title={`Click to filter statement by ${card.value}`}
            >
              <div className={styles.cardInner}>
                <div className={styles.cardTop}>
                  <span className={styles.cardTitle}>{card.title}</span>
                  <div className={styles.chip} />
                </div>
                <div className={styles.cardBottom}>
                  <div className={styles.cardInfo}>
                    <span className={styles.label}>{card.label}</span>
                    <span className={styles.value}>{card.value}</span>
                  </div>
                  <div className={styles.cardNumberWrapper}>
                    <span className={styles.hiddenStars}>{card.maskedDigits}</span>
                    <span className={styles.cardNumber}>
                      {formatCurrency(balances[card.id] || 0)}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          );
        })}

        <div className={styles.pocket}>
          <svg className={styles.pocketSvg} viewBox="0 0 280 160" fill="none">
            <path
              d="M 0 20 C 0 10, 5 10, 10 10 C 20 10, 25 25, 40 25 L 240 25 C 255 25, 260 10, 270 10 C 275 10, 280 10, 280 20 L 280 120 C 280 155, 260 160, 240 160 L 40 160 C 20 160, 0 155, 0 120 Z"
              fill="#1e341e"
            />
            <path
              d="M 8 22 C 8 16, 12 16, 15 16 C 23 16, 27 29, 40 29 L 240 29 C 253 29, 257 16, 265 16 C 268 16, 272 16, 272 22 L 272 120 C 272 150, 255 152, 240 152 L 40 152 C 25 152, 8 152, 8 120 Z"
              stroke="#3d5635"
              strokeWidth="1.5"
              strokeDasharray="6 4"
            />
          </svg>
          <div className={styles.pocketContent} data-action="treasury:view">
            <div className={styles.balanceBox}>
              <div className={styles.balanceStars}>******</div>
              <div className={styles.balanceReal}>
                {canViewTreasury ? formatCurrency(totalTreasuryBalance) : 'Restricted'}
              </div>
            </div>
            <div className={styles.pocketSubtitle}>Total Balance</div>
            <div className={styles.eyeIconWrapper}>
              <svg
                className={`${styles.eyeIcon} ${styles.eyeSlash}`}
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                <circle cx="12" cy="12" r="3" />
                <line x1="3" y1="3" x2="21" y2="21" />
              </svg>
              <svg
                className={`${styles.eyeIcon} ${styles.eyeOpen}`}
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                <circle cx="12" cy="12" r="3" />
              </svg>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
