export const formatCount = (num: number): string => {
  if (num < 1000) return `${num}`;

  const units = ["K", "M", "B"];
  let unitIndex = -1;

  while (num >= 1000 && unitIndex < units.length - 1) {
    num /= 1000;
    unitIndex++;
  }

  return `${parseFloat(num.toFixed(1))}${units[unitIndex]}`;
};
