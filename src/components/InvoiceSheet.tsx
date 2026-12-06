import React from 'react';
import { QuotationDocument } from '../types/invoice';
import { calculateQuotation } from '../utils/invoiceStorage';
import {
  formatAmountInWordsAed,
  formatCurrency,
  formatWholeOrDecimalQty,
} from '../utils/numberToWords';
import { ZahratTowersLogo } from './BrandGraphics';

interface InvoiceSheetProps {
  invoice: QuotationDocument;
}

const wrapTextStyle: React.CSSProperties = {
  minWidth: 0,
  overflowWrap: 'anywhere',
  wordBreak: 'break-word',
};

export const InvoiceSheet = React.forwardRef<HTMLDivElement, InvoiceSheetProps>(
  ({ invoice }, ref) => {
    const { seller, client, meta, items } = invoice;
    const { lines, totals } = calculateQuotation(
      items,
      meta.discount,
      meta.vatPercent,
      meta.deliveryCharges
    );

    const navy = seller.navyColor || '#0A1238';
    const orange = seller.orangeColor || '#FF5E00';
    const borderDark = '#475569';
    const borderSoft = '#94a3b8';
    const amountWords = formatAmountInWordsAed(totals.grandTotal);

    return (
      <div
        ref={ref}
        className="invoice-a4-sheet"
        style={{
          width: '794px',
          minHeight: '1123px',
          height: '1123px',
          backgroundColor: '#ffffff',
          color: '#0f172a',
          display: 'flex',
          flexDirection: 'column',
          fontFamily: "'DM Sans', Arial, Helvetica, sans-serif",
          boxSizing: 'border-box',
          overflow: 'hidden',
        }}
      >
        {/* Top Header Section */}
        <div
          style={{
            padding: '24px 28px 14px 28px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
          }}
        >
          {/* Left: English Company Header */}
          <div style={{ flex: 1, minWidth: 0 }}>
            {seller.companyNamePrimary.trim() && (
              <div
                style={{
                  fontSize:
                    seller.companyNamePrimary.length > 28
                      ? '18px'
                      : seller.companyNamePrimary.length > 20
                        ? '21px'
                        : '25px',
                  fontWeight: 800,
                  color: navy,
                  lineHeight: 1.08,
                  letterSpacing: '-0.3px',
                  fontFamily: "'Plus Jakarta Sans', Arial, sans-serif",
                  ...wrapTextStyle,
                }}
              >
                {seller.companyNamePrimary}
              </div>
            )}
            {seller.companyNameSecondary.trim() && (
              <div
                style={{
                  fontSize:
                    seller.companyNameSecondary.length > 26
                      ? '18px'
                      : seller.companyNameSecondary.length > 18
                        ? '21px'
                        : '24px',
                  fontWeight: 800,
                  color: orange,
                  lineHeight: 1.1,
                  letterSpacing: '-0.2px',
                  fontFamily: "'Plus Jakarta Sans', Arial, sans-serif",
                  marginTop: '2px',
                  ...wrapTextStyle,
                }}
              >
                {seller.companyNameSecondary}
              </div>
            )}

            {(seller.companyNamePrimary.trim() || seller.companyNameSecondary.trim()) && (
              <div
                style={{
                  height: '1.5px',
                  backgroundColor: orange,
                  width: '100%',
                  marginTop: '8px',
                  marginBottom: '10px',
                }}
              />
            )}

            {/* Phone */}
            {seller.phone.trim() && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
                <div
                  style={{
                    width: '22px',
                    height: '22px',
                    borderRadius: '9999px',
                    backgroundColor: navy,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  <svg width="11" height="11" viewBox="0 0 24 24" fill="#ffffff">
                    <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 16.92z" />
                  </svg>
                </div>
                <span
                  style={{
                    fontSize: '15px',
                    fontWeight: 700,
                    color: '#0f172a',
                    fontVariantNumeric: 'tabular-nums',
                    ...wrapTextStyle,
                  }}
                >
                  {seller.phone}
                </span>
              </div>
            )}

            {/* Company TRN */}
            {(seller.trn ?? '104818123200003').trim() && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
                <div
                  style={{
                    width: '22px',
                    height: '22px',
                    borderRadius: '9999px',
                    backgroundColor: navy,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                    color: '#ffffff',
                    fontSize: '7.5px',
                    fontWeight: 800,
                    letterSpacing: '0.02em',
                  }}
                >
                  TRN
                </div>
                <span
                  style={{
                    fontSize: '13.5px',
                    fontWeight: 700,
                    color: '#0f172a',
                    fontVariantNumeric: 'tabular-nums',
                    letterSpacing: '0.04em',
                    ...wrapTextStyle,
                  }}
                >
                  {(seller.trn ?? '104818123200003').trim()}
                </span>
              </div>
            )}

            {/* English Address */}
            {(seller.addressLine1.trim() || seller.addressLine2.trim()) && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <div
                  style={{
                    width: '22px',
                    height: '22px',
                    borderRadius: '9999px',
                    backgroundColor: navy,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#ffffff" strokeWidth="2.4">
                    <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" />
                    <circle cx="12" cy="10" r="3" fill="#ffffff" />
                  </svg>
                </div>
                <div style={{ fontSize: '12px', lineHeight: 1.35, color: '#0f172a', ...wrapTextStyle }}>
                  {seller.addressLine1.trim() && <div>{seller.addressLine1}</div>}
                  {seller.addressLine2.trim() && <div>{seller.addressLine2}</div>}
                </div>
              </div>
            )}
          </div>

          {/* Center Emblem */}
          <div style={{ flexShrink: 0 }}>
            <ZahratTowersLogo
              navyColor={navy}
              orangeColor={orange}
              customLogoDataUrl={seller.customLogoDataUrl}
            />
          </div>

          {/* Right: Arabic Company Header */}
          <div style={{ flex: 1, minWidth: 0, textAlign: 'right' }}>
            {seller.companyArabicPrimary.trim() && (
              <div
                dir="rtl"
                style={{
                  fontSize: seller.companyArabicPrimary.length > 22 ? '23px' : '29px',
                  fontWeight: 800,
                  color: navy,
                  lineHeight: 1.15,
                  fontFamily: "'Noto Sans Arabic', Arial, sans-serif",
                  ...wrapTextStyle,
                }}
              >
                {seller.companyArabicPrimary}
              </div>
            )}
            {seller.companyArabicSecondary.trim() && (
              <div
                dir="rtl"
                style={{
                  fontSize: seller.companyArabicSecondary.length > 28 ? '15.5px' : '18.5px',
                  fontWeight: 700,
                  color: orange,
                  lineHeight: 1.25,
                  fontFamily: "'Noto Sans Arabic', Arial, sans-serif",
                  marginTop: '3px',
                  ...wrapTextStyle,
                }}
              >
                {seller.companyArabicSecondary}
              </div>
            )}

            {(seller.companyArabicPrimary.trim() || seller.companyArabicSecondary.trim()) && (
              <div
                style={{
                  height: '1.5px',
                  backgroundColor: orange,
                  width: '100%',
                  marginTop: '8px',
                  marginBottom: '14px',
                }}
              />
            )}

            {/* Arabic Address */}
            {(seller.addressArabicLine1.trim() || seller.addressArabicLine2.trim()) && (
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '8px' }}>
                <div
                  dir="rtl"
                  style={{
                    fontSize: '12px',
                    fontWeight: 700,
                    lineHeight: 1.45,
                    color: '#0f172a',
                    fontFamily: "'Noto Sans Arabic', Arial, sans-serif",
                    ...wrapTextStyle,
                  }}
                >
                  {seller.addressArabicLine1.trim() && <div>{seller.addressArabicLine1}</div>}
                  {seller.addressArabicLine2.trim() && <div>{seller.addressArabicLine2}</div>}
                </div>
                <div
                  style={{
                    width: '22px',
                    height: '22px',
                    borderRadius: '9999px',
                    backgroundColor: navy,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#ffffff" strokeWidth="2.4">
                    <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" />
                    <circle cx="12" cy="10" r="3" fill="#ffffff" />
                  </svg>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Full-Width Diagonal-Cut QUOTATION Banner */}
        <div style={{ width: '100%', height: '50px', position: 'relative', flexShrink: 0 }}>
          <svg
            viewBox="0 0 794 50"
            width="794"
            height="50"
            preserveAspectRatio="none"
            style={{ display: 'block', width: '100%', height: '50px' }}
          >
            {/* Full Navy Base */}
            <rect x="0" y="0" width="794" height="50" fill={navy} />
            {/* Left White & Orange Diagonal Slanted Stripes */}
            <polygon points="108,50 148,0 218,0 178,50" fill="#ffffff" />
            <polygon points="122,18 136,0 198,0 184,18" fill={orange} />
            <polygon points="116,50 130,34 192,34 178,50" fill={orange} />

            {/* Right White & Orange Diagonal Slanted Stripes */}
            <polygon points="576,50 616,0 686,0 646,50" fill="#ffffff" />
            <polygon points="598,18 612,0 674,0 660,18" fill={orange} />
            <polygon points="586,50 600,34 662,34 648,50" fill={orange} />
          </svg>
          <div
            style={{
              position: 'absolute',
              inset: 0,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#ffffff',
              fontSize: '26px',
              fontWeight: 800,
              letterSpacing: '0.06em',
              fontFamily: "'Plus Jakarta Sans', Arial, sans-serif",
            }}
          >
            {seller.documentTitle || 'QUOTATION'}
          </div>
        </div>

        {/* Main Body Content Container */}
        <div
          style={{
            flex: 1,
            display: 'flex',
            flexDirection: 'column',
            padding: '18px 28px 16px 28px',
            minWidth: 0,
          }}
        >
          {/* Client & Quotation Date/Number Row */}
          <div
            style={{
              display: 'flex',
              alignItems: 'stretch',
              marginBottom: '16px',
              minHeight: '58px',
            }}
          >
            {/* Left: Client & Address */}
            <div
              style={{
                width: '50%',
                minWidth: 0,
                paddingRight: '18px',
                borderRight: `1.5px solid ${orange}`,
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                gap: '10px',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'baseline', gap: '12px', minWidth: 0 }}>
                <span style={{ width: '72px', flexShrink: 0, fontWeight: 700, fontSize: '13.5px', color: navy }}>
                  Client:
                </span>
                <span
                  style={{
                    fontSize: '13.5px',
                    fontWeight: 600,
                    color: '#0f172a',
                    ...wrapTextStyle,
                  }}
                >
                  {client.name.trim() ? client.name : '-'}
                </span>
              </div>

              {client.trn && client.trn.trim() ? (
                <div style={{ display: 'flex', alignItems: 'baseline', gap: '12px', minWidth: 0 }}>
                  <span style={{ width: '72px', flexShrink: 0, fontWeight: 700, fontSize: '13.5px', color: navy }}>
                    TRN:
                  </span>
                  <span
                    style={{
                      fontSize: '13px',
                      fontWeight: 600,
                      color: '#0f172a',
                      fontVariantNumeric: 'tabular-nums',
                      letterSpacing: '0.04em',
                      ...wrapTextStyle,
                    }}
                  >
                    {client.trn.trim()}
                  </span>
                </div>
              ) : null}

              <div style={{ display: 'flex', alignItems: 'baseline', gap: '12px', minWidth: 0 }}>
                <span style={{ width: '72px', flexShrink: 0, fontWeight: 700, fontSize: '13.5px', color: navy }}>
                  Address:
                </span>
                <span
                  style={{
                    fontSize: '13px',
                    color: '#1e293b',
                    whiteSpace: 'pre-line',
                    ...wrapTextStyle,
                  }}
                >
                  {client.address.trim() ? client.address : '-'}
                </span>
              </div>
            </div>

            {/* Right: Date & Quotation No */}
            <div
              style={{
                width: '50%',
                minWidth: 0,
                paddingLeft: '22px',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                gap: '10px',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'baseline', gap: '12px', minWidth: 0 }}>
                <span style={{ width: '108px', flexShrink: 0, fontWeight: 700, fontSize: '13.5px', color: navy }}>
                  Date:
                </span>
                <span
                  style={{
                    fontSize: '13.5px',
                    fontWeight: 500,
                    color: '#0f172a',
                    fontVariantNumeric: 'tabular-nums',
                    ...wrapTextStyle,
                  }}
                >
                  {meta.date || '-'}
                </span>
              </div>

              <div style={{ display: 'flex', alignItems: 'baseline', gap: '12px', minWidth: 0 }}>
                <span style={{ width: '108px', flexShrink: 0, fontWeight: 700, fontSize: '13.5px', color: navy }}>
                  Quotation No:
                </span>
                <span
                  style={{
                    fontSize: '14px',
                    fontWeight: 700,
                    color: '#0f172a',
                    fontVariantNumeric: 'tabular-nums',
                    ...wrapTextStyle,
                  }}
                >
                  {meta.quotationNo || '-'}
                </span>
              </div>
            </div>
          </div>

          {/* 7-Column Items Table */}
          <div
            style={{
              flex: 1,
              display: 'flex',
              flexDirection: 'column',
              border: `1.2px solid ${borderDark}`,
              minHeight: 0,
              overflow: 'hidden',
              marginBottom: '16px',
            }}
          >
            {/* Dark Navy Table Header */}
            <div
              style={{
                display: 'flex',
                backgroundColor: navy,
                color: '#ffffff',
                fontSize: '12px',
                fontWeight: 600,
                textAlign: 'center',
                borderBottom: `1.2px solid ${borderDark}`,
                flexShrink: 0,
              }}
            >
              <div style={{ width: '56px', flexShrink: 0, padding: '9px 4px', borderRight: '1px solid rgba(255,255,255,0.28)' }}>
                S.No
              </div>
              <div style={{ flex: 1.4, minWidth: 0, padding: '9px 8px', borderRight: '1px solid rgba(255,255,255,0.28)' }}>
                Description
              </div>
              <div style={{ flex: 1.15, minWidth: 0, padding: '9px 8px', borderRight: '1px solid rgba(255,255,255,0.28)' }}>
                Size / Specification
              </div>
              <div style={{ width: '64px', flexShrink: 0, padding: '9px 4px', borderRight: '1px solid rgba(255,255,255,0.28)' }}>
                Unit
              </div>
              <div style={{ width: '74px', flexShrink: 0, padding: '9px 4px', borderRight: '1px solid rgba(255,255,255,0.28)' }}>
                Qty
              </div>
              <div style={{ width: '92px', flexShrink: 0, padding: '9px 10px', textAlign: 'right', borderRight: '1px solid rgba(255,255,255,0.28)' }}>
                Rate (AED)
              </div>
              <div style={{ width: '108px', flexShrink: 0, padding: '9px 10px', textAlign: 'right' }}>
                Total (AED)
              </div>
            </div>

            {/* Table Body with Continuous Vertical Borders */}
            <div style={{ flex: 1, display: 'flex', position: 'relative', minWidth: 0, minHeight: 0 }}>
              <div
                style={{
                  position: 'absolute',
                  inset: 0,
                  display: 'flex',
                  pointerEvents: 'none',
                  zIndex: 2,
                }}
              >
                <div style={{ width: '56px', flexShrink: 0, borderRight: `1px solid ${borderDark}` }} />
                <div style={{ flex: 1.4, minWidth: 0, borderRight: `1px solid ${borderDark}` }} />
                <div style={{ flex: 1.15, minWidth: 0, borderRight: `1px solid ${borderDark}` }} />
                <div style={{ width: '64px', flexShrink: 0, borderRight: `1px solid ${borderDark}` }} />
                <div style={{ width: '74px', flexShrink: 0, borderRight: `1px solid ${borderDark}` }} />
                <div style={{ width: '92px', flexShrink: 0, borderRight: `1px solid ${borderDark}` }} />
                <div style={{ width: '108px', flexShrink: 0 }} />
              </div>

              <div style={{ width: '100%', position: 'relative', zIndex: 1 }}>
                {lines.map((line, idx) => {
                  const rowMinHeight =
                    lines.length <= 3
                      ? '58px'
                      : lines.length <= 6
                        ? '40px'
                        : lines.length <= 9
                          ? '31px'
                          : '24px';
                  const rowPadY =
                    lines.length <= 6 ? '9px' : lines.length <= 9 ? '5px' : '3.5px';
                  const rowFontSize =
                    lines.length <= 6 ? '12.5px' : lines.length <= 9 ? '11.5px' : '10.5px';
                  return (
                  <div
                    key={line.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      fontSize: rowFontSize,
                      fontVariantNumeric: 'tabular-nums',
                      backgroundColor: lines.length > 1 && idx % 2 === 1 ? '#f8fafc' : 'transparent',
                      borderBottom: lines.length > 1 ? `1px solid #e2e8f0` : 'none',
                      minHeight: rowMinHeight,
                    }}
                  >
                    <div
                      style={{
                        width: '56px',
                        flexShrink: 0,
                        padding: `${rowPadY} 4px`,
                        textAlign: 'center',
                        fontWeight: 700,
                        fontSize: lines.length <= 9 ? '14px' : '11.5px',
                        color: '#0f172a',
                      }}
                    >
                      {idx + 1}
                    </div>
                    <div
                      style={{
                        flex: 1.4,
                        minWidth: 0,
                        padding: `${rowPadY} 10px`,
                        fontWeight: 700,
                        color: '#0f172a',
                        whiteSpace: 'pre-line',
                        lineHeight: lines.length <= 9 ? 1.35 : 1.22,
                        ...wrapTextStyle,
                      }}
                    >
                      {line.description || ' '}
                    </div>
                    <div
                      style={{
                        flex: 1.15,
                        minWidth: 0,
                        padding: `${rowPadY} 10px`,
                        textAlign: 'center',
                        color: '#0f172a',
                        whiteSpace: 'pre-line',
                        lineHeight: lines.length <= 9 ? 1.35 : 1.22,
                        ...wrapTextStyle,
                      }}
                    >
                      {line.specification || '-'}
                    </div>
                    <div
                      style={{
                        width: '64px',
                        flexShrink: 0,
                        padding: `${rowPadY} 4px`,
                        textAlign: 'center',
                        fontWeight: 700,
                        color: '#0f172a',
                      }}
                    >
                      {line.unit}
                    </div>
                    <div
                      style={{
                        width: '74px',
                        flexShrink: 0,
                        padding: `${rowPadY} 6px`,
                        textAlign: 'center',
                        fontWeight: 600,
                        color: '#0f172a',
                      }}
                    >
                      {formatWholeOrDecimalQty(line.quantity)}
                    </div>
                    <div
                      style={{
                        width: '92px',
                        flexShrink: 0,
                        padding: `${rowPadY} 10px`,
                        textAlign: 'right',
                        fontWeight: 600,
                        color: '#0f172a',
                      }}
                    >
                      {formatCurrency(line.rate)}
                    </div>
                    <div
                      style={{
                        width: '108px',
                        flexShrink: 0,
                        padding: `${rowPadY} 10px`,
                        textAlign: 'right',
                        fontWeight: 700,
                        color: '#0f172a',
                      }}
                    >
                      {formatCurrency(line.total)}
                    </div>
                  </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Bottom Split: Left Thank You + Amount in Words | Right Totals Card */}
          <div style={{ display: 'flex', gap: '18px', alignItems: 'stretch', flexShrink: 0 }}>
            {/* Left ~52% */}
            <div
              style={{
                width: '51%',
                minWidth: 0,
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                gap: '12px',
              }}
            >
              {/* Orange-Bordered Rounded Thank You Box */}
              <div
                style={{
                  border: `1.5px solid ${orange}`,
                  borderRadius: '8px',
                  padding: '14px 16px',
                  textAlign: 'center',
                  flex: 1,
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'center',
                  alignItems: 'center',
                }}
              >
                <div
                  style={{
                    fontFamily: "'Great Vibes', Georgia, cursive",
                    fontSize: '30px',
                    color: orange,
                    lineHeight: 1.15,
                    marginBottom: '6px',
                    ...wrapTextStyle,
                  }}
                >
                  {seller.thankYouScript}
                </div>

                {/* Decorative Line with Dots & Center Diamond */}
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    width: '82%',
                    gap: '8px',
                    margin: '4px 0 8px 0',
                  }}
                >
                  <div style={{ flex: 1, height: '1px', backgroundColor: navy }} />
                  <span style={{ width: '5px', height: '5px', borderRadius: '9999px', backgroundColor: navy }} />
                  <div style={{ width: '26px', height: '1px', backgroundColor: navy }} />
                  <span
                    style={{
                      width: '6px',
                      height: '6px',
                      backgroundColor: navy,
                      transform: 'rotate(45deg)',
                    }}
                  />
                  <div style={{ width: '26px', height: '1px', backgroundColor: navy }} />
                  <span style={{ width: '5px', height: '5px', borderRadius: '9999px', backgroundColor: navy }} />
                  <div style={{ flex: 1, height: '1px', backgroundColor: navy }} />
                </div>

                <div
                  style={{
                    fontSize: '12px',
                    fontWeight: 700,
                    color: navy,
                    lineHeight: 1.4,
                    maxWidth: '280px',
                    ...wrapTextStyle,
                  }}
                >
                  {seller.thankYouSubtext}
                </div>
              </div>

              {/* Rounded Amount In Words Box */}
              <div
                style={{
                  border: `1px solid ${borderSoft}`,
                  borderRadius: '6px',
                  display: 'flex',
                  alignItems: 'stretch',
                  overflow: 'hidden',
                  minHeight: '48px',
                }}
              >
                <div
                  style={{
                    width: '92px',
                    flexShrink: 0,
                    borderRight: `1px solid ${borderSoft}`,
                    padding: '6px 8px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    textAlign: 'center',
                    fontWeight: 700,
                    fontSize: '11.5px',
                    color: navy,
                    lineHeight: 1.25,
                  }}
                >
                  Amount In Words
                </div>
                <div
                  style={{
                    flex: 1,
                    minWidth: 0,
                    padding: '6px 10px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    textAlign: 'center',
                    fontWeight: 700,
                    fontSize: '12px',
                    color: navy,
                    lineHeight: 1.3,
                    ...wrapTextStyle,
                  }}
                >
                  {amountWords}
                </div>
              </div>
            </div>

            {/* Right ~49%: Rounded Summary Card + Vivid Orange Grand Total Bar */}
            <div
              style={{
                width: '49%',
                minWidth: 0,
                border: `1.5px solid ${borderDark}`,
                borderRadius: '8px',
                overflow: 'hidden',
                display: 'flex',
                flexDirection: 'column',
                fontVariantNumeric: 'tabular-nums',
              }}
            >
              <div style={{ display: 'flex', borderBottom: `1px solid ${borderSoft}` }}>
                <div
                  style={{
                    width: '50%',
                    padding: '6.5px 12px',
                    borderRight: `1px solid ${borderSoft}`,
                    fontWeight: 700,
                    fontSize: '12px',
                    color: navy,
                  }}
                >
                  Total (AED)
                </div>
                <div
                  style={{
                    width: '50%',
                    padding: '6.5px 14px',
                    textAlign: 'right',
                    fontWeight: 600,
                    fontSize: '12.5px',
                    color: '#0f172a',
                  }}
                >
                  {formatCurrency(totals.subtotal)}
                </div>
              </div>

              <div style={{ display: 'flex', borderBottom: `1px solid ${borderSoft}` }}>
                <div
                  style={{
                    width: '50%',
                    padding: '6.5px 12px',
                    borderRight: `1px solid ${borderSoft}`,
                    fontWeight: 700,
                    fontSize: '12px',
                    color: navy,
                  }}
                >
                  Discount
                </div>
                <div
                  style={{
                    width: '50%',
                    padding: '6.5px 14px',
                    textAlign: 'right',
                    fontWeight: 600,
                    fontSize: '12.5px',
                    color: '#0f172a',
                  }}
                >
                  {totals.discount > 0 ? formatCurrency(totals.discount) : '-'}
                </div>
              </div>

              <div style={{ display: 'flex', borderBottom: `1px solid ${borderSoft}` }}>
                <div
                  style={{
                    width: '50%',
                    padding: '6.5px 12px',
                    borderRight: `1px solid ${borderSoft}`,
                    fontWeight: 700,
                    fontSize: '12px',
                    color: navy,
                  }}
                >
                  Delivery Charges
                </div>
                <div
                  style={{
                    width: '50%',
                    padding: '6.5px 14px',
                    textAlign: 'right',
                    fontWeight: 600,
                    fontSize: '12.5px',
                    color: '#0f172a',
                  }}
                >
                  {totals.deliveryCharges > 0 ? formatCurrency(totals.deliveryCharges) : '-'}
                </div>
              </div>

              <div style={{ display: 'flex', borderBottom: `1px solid ${borderSoft}` }}>
                <div
                  style={{
                    width: '50%',
                    padding: '6.5px 12px',
                    borderRight: `1px solid ${borderSoft}`,
                    fontWeight: 700,
                    fontSize: '12px',
                    color: navy,
                  }}
                >
                  Taxable Amount
                </div>
                <div
                  style={{
                    width: '50%',
                    padding: '6.5px 14px',
                    textAlign: 'right',
                    fontWeight: 600,
                    fontSize: '12.5px',
                    color: '#0f172a',
                  }}
                >
                  {formatCurrency(totals.taxableAmount)}
                </div>
              </div>

              <div style={{ display: 'flex', borderBottom: `1.5px solid ${orange}` }}>
                <div
                  style={{
                    width: '50%',
                    padding: '6.5px 12px',
                    borderRight: `1px solid ${borderSoft}`,
                    fontWeight: 700,
                    fontSize: '12px',
                    color: navy,
                  }}
                >
                  VAT {(Number.isFinite(meta.vatPercent) ? meta.vatPercent : 0).toFixed(2)}%
                </div>
                <div
                  style={{
                    width: '50%',
                    padding: '6.5px 14px',
                    textAlign: 'right',
                    fontWeight: 600,
                    fontSize: '12.5px',
                    color: '#0f172a',
                  }}
                >
                  {formatCurrency(totals.vatAmount)}
                </div>
              </div>

              {/* Vivid Orange Grand Total Bar */}
              <div
                style={{
                  flex: 1,
                  backgroundColor: orange,
                  color: navy,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '10px 14px',
                  gap: '8px',
                }}
              >
                <span style={{ fontSize: '14.5px', fontWeight: 800, whiteSpace: 'nowrap' }}>
                  Grand Total (AED)
                </span>
                <span
                  style={{
                    fontSize:
                      totals.grandTotal >= 10000000
                        ? '16px'
                        : totals.grandTotal >= 1000000
                          ? '18px'
                          : '20px',
                    fontWeight: 800,
                    whiteSpace: 'nowrap',
                  }}
                >
                  {formatCurrency(totals.grandTotal)}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Split Navy & Orange Diagonal Footer Banner */}
        <div style={{ width: '100%', height: '42px', position: 'relative', flexShrink: 0 }}>
          <svg
            viewBox="0 0 794 42"
            width="794"
            height="42"
            preserveAspectRatio="none"
            style={{ display: 'block', width: '100%', height: '42px' }}
          >
            {/* Left Navy + Orange Diagonal */}
            <polygon points="0,0 132,0 144,42 0,42" fill={navy} />
            <polygon points="132,0 144,0 156,42 144,42" fill={orange} />

            {/* Right Orange + Navy Diagonal */}
            <polygon points="650,0 662,0 650,42 638,42" fill={orange} />
            <polygon points="662,0 794,0 794,42 650,42" fill={navy} />
          </svg>

          {/* Center White Gap Ornament + Thank You Script */}
          <div
            style={{
              position: 'absolute',
              inset: 0,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              paddingLeft: '165px',
              paddingRight: '165px',
              gap: '10px',
            }}
          >
            <div style={{ flex: 1, height: '1px', backgroundColor: navy }} />
            <span style={{ width: '5px', height: '5px', borderRadius: '9999px', backgroundColor: navy, flexShrink: 0 }} />
            <span
              style={{
                fontFamily: "'Great Vibes', Georgia, cursive",
                fontSize: '23px',
                color: orange,
                whiteSpace: 'nowrap',
              }}
            >
              {seller.thankYouScript}
            </span>
            <span style={{ width: '5px', height: '5px', borderRadius: '9999px', backgroundColor: navy, flexShrink: 0 }} />
            <div style={{ flex: 1, height: '1px', backgroundColor: navy }} />
          </div>
        </div>
      </div>
    );
  }
);

InvoiceSheet.displayName = 'InvoiceSheet';
