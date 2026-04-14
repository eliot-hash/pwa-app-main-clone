export interface FooterLink {
  label: string;
}

export interface FooterColumn {
  title: string;
  links: FooterLink[];
}

export const FOOTER_COLUMNS: FooterColumn[] = [
  {
    title: "Google Play",
    links: [
      { label: "Play Pass" },
      { label: "Play Points" },
      { label: "Gift cards" },
      { label: "Redeem" },
      { label: "Refund policy" },
    ],
  },
  {
    title: "Kids & family",
    links: [
      { label: "Parent Guide" },
      { label: "Family sharing" },
    ],
  },
];

export const FOOTER_BOTTOM_LINKS: string[] = [
  "Terms of Service",
  "Privacy",
  "About Google Play",
  "Developers",
  "Google Store",
  "All prices include VAT.",
];
