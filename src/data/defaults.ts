import type { Account, AccountType, Category } from "@/types";

export const MONTH_NAMES = [
  "يناير",
  "فبراير",
  "مارس",
  "أبريل",
  "مايو",
  "يونيو",
  "يوليو",
  "أغسطس",
  "سبتمبر",
  "أكتوبر",
  "نوفمبر",
  "ديسمبر",
];

export const WEEKDAY_SHORT = ["أحد", "إثنين", "ثلاثاء", "أربعاء", "خميس", "جمعة", "سبت"];

export const DEFAULT_CATEGORIES: Category[] = [
  { id: "food", name: "الأكل والشرب", icon: "ri-restaurant-2-line", color: "#E8823B", isDefault: true },
  { id: "transport", name: "المواصلات", icon: "ri-bus-2-line", color: "#3B82C4", isDefault: true },
  { id: "education", name: "التعليم والكورسات", icon: "ri-book-open-line", color: "#7C5CD6", isDefault: true },
  { id: "university", name: "الجامعة", icon: "ri-graduation-cap-line", color: "#2F7E6A", isDefault: true },
  { id: "clothes", name: "الملابس", icon: "ri-t-shirt-line", color: "#D0699B", isDefault: true },
  { id: "internet", name: "الإنترنت والاتصالات", icon: "ri-wifi-line", color: "#3AA6A0", isDefault: true },
  { id: "subscriptions", name: "الاشتراكات", icon: "ri-repeat-2-line", color: "#C48B2C", isDefault: true },
  { id: "shopping", name: "التسوق", icon: "ri-shopping-bag-3-line", color: "#D2604B", isDefault: true },
  { id: "health", name: "الصحة", icon: "ri-heart-pulse-line", color: "#C94F5A", isDefault: true },
  { id: "entertainment", name: "الترفيه", icon: "ri-gamepad-line", color: "#5C7CFA", isDefault: true },
  { id: "home", name: "مصروفات المنزل", icon: "ri-home-4-line", color: "#8A7A5C", isDefault: true },
  { id: "other", name: "أخرى", icon: "ri-more-2-line", color: "#8A8F98", isDefault: true },
];

export function isWallet(type?: AccountType) {
  return type === "wallet" || type === "vodafone";
}

export const ACCOUNT_TYPES: { value: AccountType; label: string; icon: string; color: string }[] = [
  { value: "cash", label: "كاش ورقي", icon: "ri-money-dollar-box-line", color: "#2F7E6A" },
  { value: "instapay", label: "إنستا باي", icon: "ri-exchange-dollar-line", color: "#5C7CFA" },
  { value: "wallet", label: "محفظة", icon: "ri-wallet-line", color: "#D2604B" },
  { value: "vodafone", label: "فودافون كاش", icon: "ri-smartphone-line", color: "#C94F5A" },
  { value: "bank", label: "حساب بنكي", icon: "ri-bank-line", color: "#3B82C4" },
  { value: "custom", label: "حساب مخصص", icon: "ri-shield-star-line", color: "#7C5CD6" },
];

export const DEFAULT_ACCOUNTS: Account[] = [
  {
    id: "acc-cash",
    name: "كاش ورقي",
    type: "cash",
    openingBalance: 0,
    color: "#2F7E6A",
    icon: "ri-money-dollar-box-line",
  },
  {
    id: "acc-instapay",
    name: "إنستا باي",
    type: "instapay",
    openingBalance: 0,
    color: "#5C7CFA",
    icon: "ri-exchange-dollar-line",
  },
  {
    id: "acc-wallet-cash",
    name: "محفظة كاش",
    type: "wallet",
    openingBalance: 0,
    color: "#D2604B",
    icon: "ri-smartphone-line",
  },
];

export const COLOR_SWATCHES = [
  "#2F7E6A",
  "#3AA6A0",
  "#3B82C4",
  "#5C7CFA",
  "#7C5CD6",
  "#D0699B",
  "#D2604B",
  "#C94F5A",
  "#E8823B",
  "#C48B2C",
  "#8A7A5C",
  "#8A8F98",
];

export const ICON_CHOICES = [
  "ri-wallet-3-line",
  "ri-exchange-dollar-line",
  "ri-smartphone-line",
  "ri-wallet-line",
  "ri-bank-line",
  "ri-shield-star-line",
  "ri-restaurant-2-line",
  "ri-bus-2-line",
  "ri-book-open-line",
  "ri-graduation-cap-line",
  "ri-t-shirt-line",
  "ri-wifi-line",
  "ri-repeat-2-line",
  "ri-shopping-bag-3-line",
  "ri-heart-pulse-line",
  "ri-gamepad-line",
  "ri-home-4-line",
  "ri-plane-line",
  "ri-gift-line",
  "ri-cup-line",
  "ri-car-line",
  "ri-more-2-line",
];