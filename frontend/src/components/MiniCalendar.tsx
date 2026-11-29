/* Created by Vioniqa */
import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

const WEEKDAYS_TR = ["P", "S", "Ç", "P", "C", "C", "P"];
const MONTHS_TR = [
  "Ocak",
  "Şubat",
  "Mart",
  "Nisan",
  "Mayıs",
  "Haziran",
  "Temmuz",
  "Ağustos",
  "Eylül",
  "Ekim",
  "Kasım",
  "Aralık",
];

function toIso(y: number, mZero: number, d: number): string {
  const dt = new Date(y, mZero, d);
  const ny = dt.getFullYear();
  const nm = String(dt.getMonth() + 1).padStart(2, "0");
  const nd = String(dt.getDate()).padStart(2, "0");
  return `${ny}-${nm}-${nd}`;
}

export function MiniCalendar({
  selectedDate,
  todayIso,
  onSelectDate,
}: {
  selectedDate: string;
  todayIso: string;
  onSelectDate: (iso: string) => void;
}) {
  const [selY, selM] = selectedDate.split("-").map(Number);
  const [viewYear, setViewYear] = useState<number>(selY || new Date().getFullYear());
  const [viewMonth, setViewMonth] = useState<number>((selM || new Date().getMonth() + 1) - 1);

  useEffect(() => {
    const [y, m] = selectedDate.split("-").map(Number);
    if (y && m) {
      setViewYear(y);
      setViewMonth(m - 1);
    }
  }, [selectedDate]);

  const cells = useMemo(() => {
    const firstOfMonth = new Date(viewYear, viewMonth, 1);
    // Monday = 0, ..., Sunday = 6
    const startOffset = (firstOfMonth.getDay() + 6) % 7;
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const daysInPrevMonth = new Date(viewYear, viewMonth, 0).getDate();

    const list: Array<{
      iso: string;
      day: number;
      inCurrentMonth: boolean;
      isWeekend: boolean;
      isFuture: boolean;
    }> = [];

    for (let i = 0; i < 42; i++) {
      let iso: string;
      let day: number;
      let inCurrentMonth = true;
      if (i < startOffset) {
        day = daysInPrevMonth - startOffset + i + 1;
        iso = toIso(viewYear, viewMonth - 1, day);
        inCurrentMonth = false;
      } else if (i >= startOffset + daysInMonth) {
        day = i - (startOffset + daysInMonth) + 1;
        iso = toIso(viewYear, viewMonth + 1, day);
        inCurrentMonth = false;
      } else {
        day = i - startOffset + 1;
        iso = toIso(viewYear, viewMonth, day);
      }
      const col = i % 7;
      list.push({
        iso,
        day,
        inCurrentMonth,
        isWeekend: col === 5 || col === 6,
        isFuture: iso > todayIso,
      });
    }
    return list;
  }, [viewYear, viewMonth, todayIso]);

  const shiftMonth = (delta: number) => {
    const next = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(next.getFullYear());
    setViewMonth(next.getMonth());
  };

  return (
    <div className="w-[248px] select-none rounded-[12px] border border-[#E6E6E6] bg-white p-3.5 shadow-sm dark:border-[#2A2A2A] dark:bg-[#1A1A1A]">
      {/* Month Header */}
      <div className="mb-2.5 flex items-center justify-between px-1">
        <button
          type="button"
          onClick={() => shiftMonth(-1)}
          title="Önceki Ay"
          className="flex h-6.5 w-6.5 cursor-pointer items-center justify-center rounded-[6px] text-[#666666] transition-colors hover:bg-[#F3F4F6] hover:text-[#171717] dark:text-[#A3A3A3] dark:hover:bg-[#262626] dark:hover:text-white"
        >
          <ChevronLeft className="h-3.5 w-3.5" />
        </button>
        <span className="text-[12.5px] font-semibold tracking-[-0.01em] text-[#171717] dark:text-[#F5F5F5]">
          {MONTHS_TR[viewMonth]} {viewYear}
        </span>
        <button
          type="button"
          onClick={() => shiftMonth(1)}
          title="Sonraki Ay"
          className="flex h-6.5 w-6.5 cursor-pointer items-center justify-center rounded-[6px] text-[#666666] transition-colors hover:bg-[#F3F4F6] hover:text-[#171717] dark:text-[#A3A3A3] dark:hover:bg-[#262626] dark:hover:text-white"
        >
          <ChevronRight className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Weekday Labels: P S Ç P C C P */}
      <div className="mb-1 grid grid-cols-7 text-center">
        {WEEKDAYS_TR.map((d, idx) => (
          <div
            key={`${d}-${idx}`}
            className="py-1 text-[11px] font-semibold text-[#878787] dark:text-[#8A8A8A]"
          >
            {d}
          </div>
        ))}
      </div>

      {/* 6x7 Day Grid */}
      <div className="grid grid-cols-7 gap-y-0.5 text-center">
        {cells.map((cell) => {
          const isSelected = cell.iso === selectedDate;
          const isToday = cell.iso === todayIso;
          return (
            <button
              key={cell.iso}
              type="button"
              disabled={cell.isFuture}
              onClick={() => onSelectDate(cell.iso)}
              className={`mx-auto flex h-7.5 w-7.5 items-center justify-center rounded-full text-[12.5px] tabular-nums transition-colors ${
                cell.isFuture ? "cursor-not-allowed opacity-30" : "cursor-pointer"
              } ${
                isSelected
                  ? "bg-[#171717] font-bold text-white dark:bg-[#E5E5E5] dark:text-[#171717]"
                  : !cell.inCurrentMonth
                    ? "text-[#B8B8B8] hover:bg-[#F3F4F6] dark:text-[#555555] dark:hover:bg-[#262626]"
                    : cell.isWeekend
                      ? "font-medium text-[#7A7A7A] hover:bg-[#F3F4F6] dark:text-[#8E8E8E] dark:hover:bg-[#262626]"
                      : "font-semibold text-[#171717] hover:bg-[#F3F4F6] dark:text-[#F5F5F5] dark:hover:bg-[#262626]"
              } ${
                isToday && !isSelected
                  ? "ring-1 ring-[#C72232] ring-inset"
                  : ""
              }`}
            >
              {cell.day}
            </button>
          );
        })}
      </div>
    </div>
  );
}
