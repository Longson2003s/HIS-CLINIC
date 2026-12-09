import { RoomType } from '@/types/his.types';

export const ROOM_TYPE_LABELS: Record<RoomType, string> = {
  CONSULTATION: 'Phòng khám chuyên khoa Mắt',
  LAB: 'Phòng Xét nghiệm (CLS)',
  IMAGING: 'Phòng CĐHA Mắt (OCT / Đáy mắt / Siêu âm)',
  PROCEDURE: 'Phòng Thủ thuật Nhãn khoa',
  PHARMACY: 'Nhà thuốc',
  CASHIER: 'Quầy Thu ngân',
  OPTICAL: 'Quầy Kính thuốc & Mài lắp',
};

export const ROOM_TYPE_BADGES: Record<RoomType, string> = {
  CONSULTATION: 'bg-cyan-50 text-cyan-800 border-cyan-200',
  LAB: 'bg-teal-50 text-teal-800 border-teal-200',
  IMAGING: 'bg-sky-50 text-sky-800 border-sky-200',
  PROCEDURE: 'bg-amber-50 text-amber-800 border-amber-200',
  PHARMACY: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  CASHIER: 'bg-slate-100 text-[#164E63] border-[#CBE4EC]',
  OPTICAL: 'bg-indigo-50 text-indigo-800 border-indigo-200',
};
