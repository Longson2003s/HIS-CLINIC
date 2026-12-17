'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Baby,
  Calendar,
  CheckCircle2,
  Clock,
  Edit3,
  History,
  Info,
  Maximize2,
  Minimize2,
  Minus,
  MoreHorizontal,
  Pencil,
  Plus,
  PlusCircle,
  Printer,
  RefreshCw,
  RotateCcw,
  Search,
  Sparkles,
  Star,
  Trash2,
  X,
  XCircle,
  Zap,
} from 'lucide-react';
import { apiClient } from '@/lib/api';
import { getDiagnosisEntryKey, getDiagnosisEyeSideMeta } from '@/lib/diagnosis';
import {
  EyeSide,
  GuardianInfo,
  Icd10Entry,
  MedicineItem,
  NationalSyncStatus,
  PatientItem,
} from '@/types/his.types';
import {
  addDaysIso,
  calculateSuggestedQuantity,
  classifyPeriodFromTime,
  createCourse,
  deriveBytFields,
  DosePeriod,
  formatCourseDateRange,
  formatDoseNumber,
  formatIsoToVi,
  generateScheduleSlots,
  inferDefaultRouteOption,
  inferDoseUnit,
  isOintment,
  isOphthalmicTopical,
  isPackOrContainerUnit,
  loadSavedTemplates,
  nextUid,
  parseQuickPrescriptionSyntax,
  REGIMEN_MODE_LABELS,
  RegimenCourse,
  RegimenMode,
  RichDraftRxItem,
  ROUTE_OPTIONS,
  SavedRxTemplate,
  saveTemplatesToStorage,
  summarizeCourseSlots,
  todayIsoDate,
} from '@/lib/prescription-builder';
import { PrescriptionPrintModal } from './PrescriptionPrintModal';

export interface ExistingPrescription {
  id: string;
  nationalPrescriptionCode: string;
  prescriptionType: string;
  status: string;
  syncStatus: NationalSyncStatus;
  isPaid: boolean;
  isDispensed: boolean;
  advice?: string | null;
  cancelReason?: string | null;
  createdAt: string;
  items: {
    id: string;
    medicineId: string;
    nationalDrugCode: string;
    medicineName: string;
    unit: string;
    quantity: number | string;
    dosageMorning?: string | null;
    dosageNoon?: string | null;
    dosageAfternoon?: string | null;
    dosageEvening?: string | null;
    eyeSide?: string | null;
    usageInstruction: string;
    days?: number | null;
  }[];
  syncLogs?: {
    id: string;
    action: string;
    syncStatus: NationalSyncStatus;
    retryCount: number;
    errorMessage?: string | null;
    lastSyncedAt?: string | null;
    nextRetryAt?: string | null;
  }[];
}

interface PatientHistoryVisit {
  id: string;
  visitCode: string;
  createdAt: string;
  doctor?: { id: string; fullName: string } | null;
  prescriptions?: {
    id: string;
    nationalPrescriptionCode: string;
    status: string;
    createdAt: string;
    items: {
      medicineName: string;
      quantity: number | string;
      unit: string;
      eyeSide?: string | null;
    }[];
  }[];
}

const SYNC_BADGE: Record<NationalSyncStatus, string> = {
  PENDING: 'bg-amber-100 text-amber-800',
  SUCCESS: 'bg-emerald-100 text-emerald-800',
  FAILED: 'bg-rose-100 text-rose-800',
  CANCELLED: 'bg-slate-200 text-slate-600',
};

const EYE_RX_ADVICE_CHIPS = [
  'Nhỏ cách nhau 5–10 phút giữa các loại thuốc nhỏ mắt',
  'Không để đầu lọ thuốc chạm vào mắt, đậy kín nắp sau khi nhỏ',
  'Không dụi mắt, tránh khói bụi và nước bẩn vào mắt',
  'Tái khám ngay nếu mắt đỏ tăng, đau nhức hoặc nhìn mờ đột ngột',
];

const QUICK_ITEM_NOTES = [
  'Nhỏ cách thuốc khác 5–10 phút',
  'Lắc đều lọ trước khi nhỏ',
  'Bảo quản ngăn mát tủ lạnh sau mở nắp',
  'Tra trước khi đi ngủ',
  'Uống sau ăn no',
];

const CATEGORY_FILTERS = [
  { key: 'ALL', label: 'Tất cả' },
  { key: 'OPHTHALMIC', label: 'Nhỏ / Tra mắt' },
  { key: 'ORAL', label: 'Thuốc uống' },
  { key: 'ANTIBIOTIC', label: 'Kháng sinh' },
] as const;

type CategoryFilterKey = (typeof CATEGORY_FILTERS)[number]['key'];
type LeftTabKey = 'prescribe' | 'templates' | 'history';

interface PrescriptionPanelProps {
  visitId: string;
  visitCode?: string;
  roomName?: string;
  patient: PatientItem;
  icd10Codes: Icd10Entry[];
  vitalWeight?: number;
  existingPrescriptions: ExistingPrescription[];
  onCompleted: () => void;
  onNotify: (type: 'ok' | 'err', text: string) => void;
  onEditDiagnosis?: () => void;
  embedded?: boolean;
  autoFocusTrigger?: number;
}

function isHighAlertMedicine(drugType?: string | null, activeIngredient?: string | null): boolean {
  if (drugType === 'NARCOTIC' || drugType === 'PSYCHOTROPIC' || drugType === 'ANTIBIOTIC') {
    return true;
  }
  const ing = (activeIngredient || '').toLowerCase();
  return (
    ing.includes('levofloxacin') ||
    ing.includes('moxifloxacin') ||
    ing.includes('tobramycin') ||
    ing.includes('dexamethasone') ||
    ing.includes('prednisolone') ||
    ing.includes('fluorometholone') ||
    ing.includes('atropine')
  );
}

function isLasaMedicine(drugType?: string | null, unit?: string | null, name?: string | null): boolean {
  const txt = `${unit || ''} ${name || ''}`.toLowerCase();
  return (
    drugType === 'ANTIBIOTIC' ||
    txt.includes('%') ||
    txt.includes('lọ') ||
    txt.includes('tuýp')
  );
}

function formatGenderDob(patient: PatientItem): string {
  const genderLabel =
    patient.gender === 'MALE' ? 'Nam' : patient.gender === 'FEMALE' ? 'Nữ' : 'Khác';
  const dobText = patient.dob ? formatIsoToVi(patient.dob.slice(0, 10)) : '';
  return dobText ? `${genderLabel} - ${dobText}` : genderLabel;
}

export function PrescriptionPanel({
  visitId,
  roomName,
  patient,
  icd10Codes,
  vitalWeight,
  existingPrescriptions,
  onCompleted,
  onNotify,
  onEditDiagnosis,
  embedded = false,
  autoFocusTrigger,
}: PrescriptionPanelProps) {
  const medSearchRef = useRef<HTMLInputElement>(null);
  const medSearchContainerRef = useRef<HTMLDivElement>(null);
  const lastVisitIdRef = useRef<string>(visitId);

  // Workbench UI state
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [leftTab, setLeftTab] = useState<LeftTabKey>('prescribe');
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilterKey>('ALL');
  const [medQuery, setMedQuery] = useState('');
  const [medResults, setMedResults] = useState<MedicineItem[]>([]);
  const [searchFocused, setSearchFocused] = useState(false);
  const [searchingMeds, setSearchingMeds] = useState(false);

  // Active item editor (left panel)
  const [activeEditor, setActiveEditor] = useState<RichDraftRxItem | null>(null);
  const [editingDraftId, setEditingDraftId] = useState<string | null>(null);
  const [showQuickNoteMenu, setShowQuickNoteMenu] = useState(false);

  // Right panel: new prescription draft
  const [draftItems, setDraftItems] = useState<RichDraftRxItem[]>([]);
  const [showDetail, setShowDetail] = useState(true);
  const [advice, setAdvice] = useState('');
  const [editingAdvice, setEditingAdvice] = useState(false);
  const [openMenuItemId, setOpenMenuItemId] = useState<string | null>(null);

  // Templates state
  const [templates, setTemplates] = useState<SavedRxTemplate[]>([]);
  const [creatingTemplate, setCreatingTemplate] = useState(false);
  const [newTemplateName, setNewTemplateName] = useState('');
  const [applyingTemplateId, setApplyingTemplateId] = useState<string | null>(null);

  // History state
  const [historyVisits, setHistoryVisits] = useState<PatientHistoryVisit[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  // Bottom bar controls
  const [printAfterSave, setPrintAfterSave] = useState(true);
  const [enableFollowUp, setEnableFollowUp] = useState(false);
  const [followUpDays, setFollowUpDays] = useState(7);

  // BYT mandatory fields (<72m) & recreate mode
  const [patientWeightKg, setPatientWeightKg] = useState<string>(
    vitalWeight ? String(vitalWeight) : patient.weightKg ? String(patient.weightKg) : '',
  );
  const [guardian, setGuardian] = useState<GuardianInfo>({
    full_name: patient.defaultGuardianInfo?.full_name || '',
    cccd: patient.defaultGuardianInfo?.cccd || '',
    phone: patient.defaultGuardianInfo?.phone || '',
    relationship: patient.defaultGuardianInfo?.relationship || 'Cha/Mẹ',
  });
  const [recreateTarget, setRecreateTarget] = useState<ExistingPrescription | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [printRxId, setPrintRxId] = useState<string | null>(null);

  // Load saved templates on mount
  useEffect(() => {
    setTemplates(loadSavedTemplates());
  }, []);

  // Reset state ONLY when switching to a different visit (never wipe draftItems on clinical chart save / re-hydration)
  useEffect(() => {
    if (lastVisitIdRef.current === visitId) return;
    lastVisitIdRef.current = visitId;
    setPatientWeightKg(
      vitalWeight ? String(vitalWeight) : patient.weightKg ? String(patient.weightKg) : '',
    );
    setGuardian({
      full_name: patient.defaultGuardianInfo?.full_name || '',
      cccd: patient.defaultGuardianInfo?.cccd || '',
      phone: patient.defaultGuardianInfo?.phone || '',
      relationship: patient.defaultGuardianInfo?.relationship || 'Cha/Mẹ',
    });
    setDraftItems([]);
    setActiveEditor(null);
    setEditingDraftId(null);
    setRecreateTarget(null);
    setCancelReason('');
    setMedQuery('');
    setMedResults([]);
    setSearchFocused(false);
    setAdvice('');
    setEditingAdvice(false);
    setEnableFollowUp(false);
    setFollowUpDays(7);
  }, [visitId, patient, vitalWeight]);

  // Sync vital weight updates without wiping prescription draft items
  useEffect(() => {
    if (vitalWeight) {
      setPatientWeightKg(String(vitalWeight));
    }
  }, [vitalWeight]);

  // Close medicine autocomplete dropdown on outside click (avoids onBlur/focus timeout race conditions)
  useEffect(() => {
    if (!searchFocused) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (
        medSearchContainerRef.current &&
        !medSearchContainerRef.current.contains(e.target as Node)
      ) {
        setSearchFocused(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    return () => document.removeEventListener('mousedown', handlePointerDown);
  }, [searchFocused]);

  // Focus medicine search when triggered externally (F4)
  useEffect(() => {
    if (autoFocusTrigger && autoFocusTrigger > 0) {
      setLeftTab('prescribe');
      setTimeout(() => medSearchRef.current?.focus(), 40);
    }
  }, [autoFocusTrigger]);

  // Keyboard shortcut F4 -> focus search; Escape -> exit fullscreen
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'F4') {
        e.preventDefault();
        setLeftTab('prescribe');
        medSearchRef.current?.focus();
      } else if (e.key === 'Escape' && isFullscreen && !printRxId) {
        setIsFullscreen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isFullscreen, printRxId]);

  // Close item dropdown menu on outside click
  useEffect(() => {
    if (!openMenuItemId) return;
    const onClick = () => setOpenMenuItemId(null);
    window.addEventListener('click', onClick);
    return () => window.removeEventListener('click', onClick);
  }, [openMenuItemId]);

  // Load patient history when opening "Lịch sử" tab
  useEffect(() => {
    if (leftTab !== 'history' || !patient?.id) return;
    let active = true;
    setLoadingHistory(true);
    apiClient
      .get<{ visits: PatientHistoryVisit[] }>(`/consultation/patients/${patient.id}/eye-history`)
      .then(({ data }) => {
        if (active) setHistoryVisits(data.visits || []);
      })
      .catch(() => {
        if (active) setHistoryVisits([]);
      })
      .finally(() => {
        if (active) setLoadingHistory(false);
      });
    return () => {
      active = false;
    };
  }, [leftTab, patient?.id]);

  // Parsed quick syntax from medQuery
  const parsedSyntax = useMemo(() => parseQuickPrescriptionSyntax(medQuery), [medQuery]);

  // Fast medicine autocomplete (supports browsing when focused and filtering by parsedSyntax.searchTerm)
  useEffect(() => {
    if (!searchFocused && !parsedSyntax.searchTerm) {
      return;
    }
    let cancelled = false;
    const keyword = parsedSyntax.searchTerm;
    const timer = setTimeout(async () => {
      setSearchingMeds(true);
      try {
        const { data } = await apiClient.get<MedicineItem[]>('/catalogs/medicines', {
          params: {
            ...(keyword ? { search: keyword } : {}),
            isActive: true,
            limit: keyword ? 20 : 30,
          },
        });
        if (!cancelled) setMedResults(data);
      } catch {
        if (!cancelled) setMedResults([]);
      } finally {
        if (!cancelled) setSearchingMeds(false);
      }
    }, keyword ? 150 : 0);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [parsedSyntax.searchTerm, searchFocused]);

  const filteredMedResults = useMemo(() => {
    if (categoryFilter === 'ALL') return medResults;
    return medResults.filter((m) => {
      if (categoryFilter === 'OPHTHALMIC') {
        return isOphthalmicTopical(m.unit, m.route, m.dosageForm);
      }
      if (categoryFilter === 'ORAL') {
        return !isOphthalmicTopical(m.unit, m.route, m.dosageForm);
      }
      if (categoryFilter === 'ANTIBIOTIC') {
        return m.drugType === 'ANTIBIOTIC';
      }
      return true;
    });
  }, [medResults, categoryFilter]);

  function buildRichItemFromMedicine(
    med: MedicineItem,
    overrides?: {
      timesPerDay?: number;
      dosePerTime?: number;
      days?: number;
      quantity?: number;
      routeCode?: string;
      note?: string;
    },
  ): RichDraftRxItem {
    const defaultRoute =
      (overrides?.routeCode
        ? ROUTE_OPTIONS.find((r) => r.code === overrides.routeCode)
        : undefined) || inferDefaultRouteOption(med.unit, med.route, med.dosageForm);
    const doseUnit = inferDoseUnit(defaultRoute, med.unit, med.dosageForm);
    const topical = isOphthalmicTopical(med.unit, med.route, med.dosageForm);
    const ointment = isOintment(med.unit, med.route, med.dosageForm);

    const timesPerDay = overrides?.timesPerDay ?? (ointment ? 1 : topical ? 4 : 2);
    const dosePerTime = overrides?.dosePerTime ?? 1;
    const days = overrides?.days ?? (topical ? 7 : 5);

    const course = createCourse({
      mode: 'CONTINUOUS',
      dosePerTime,
      timesPerDay,
      days,
      startDate: todayIsoDate(),
      preferNightForSingle: ointment,
    });
    const courses = [course];
    const quantity =
      overrides?.quantity ??
      calculateSuggestedQuantity(courses, med.unit, med.route, med.dosageForm);
    const note = overrides?.note || '';
    const derived = deriveBytFields(courses, defaultRoute.label, doseUnit, note);

    return {
      id: nextUid('draft'),
      medicineId: med.id,
      medicineName: med.name,
      activeIngredient: med.activeIngredient,
      concentration: med.concentration,
      nationalDrugCode: med.nationalDrugCode,
      drugType: med.drugType,
      unit: med.unit,
      route: med.route,
      dosageForm: med.dosageForm,
      unitPrice: Number(med.unitPrice) || 0,
      stockQuantity: med.stockQuantity,
      quantity,
      routeCode: defaultRoute.code,
      routeLabel: defaultRoute.label,
      eyeSide: defaultRoute.eyeSide,
      doseUnit,
      courses,
      note,
      ...derived,
    };
  }

  function finalizeRichItem(item: RichDraftRxItem): RichDraftRxItem {
    return {
      ...item,
      ...deriveBytFields(item.courses, item.routeLabel, item.doseUnit, item.note),
    };
  }

  function mergeEditorIntoDrafts(
    currentDrafts: RichDraftRxItem[],
    editor: RichDraftRxItem | null,
    editId: string | null,
  ): { nextItems: RichDraftRxItem[]; updatedExisting: boolean } {
    if (!editor) {
      return { nextItems: currentDrafts, updatedExisting: false };
    }
    const finalized = finalizeRichItem(editor);
    if (editId) {
      return {
        nextItems: currentDrafts.map((item) => (item.id === editId ? finalized : item)),
        updatedExisting: true,
      };
    }
    const existingIdx = currentDrafts.findIndex(
      (i) => i.medicineId === finalized.medicineId && i.eyeSide === finalized.eyeSide,
    );
    if (existingIdx >= 0) {
      return {
        nextItems: currentDrafts.map((item, i) => (i === existingIdx ? finalized : item)),
        updatedExisting: true,
      };
    }
    return {
      nextItems: [...currentDrafts, finalized],
      updatedExisting: false,
    };
  }

  function handleSelectMedicineFromSearch(med: MedicineItem) {
    // Auto-commit the currently open medicine into the draft list so selecting a 2nd medicine never overwrites the 1st
    if (activeEditor) {
      const editorSnapshot = activeEditor;
      const editIdSnapshot = editingDraftId;
      setDraftItems(
        (prev) => mergeEditorIntoDrafts(prev, editorSnapshot, editIdSnapshot).nextItems,
      );
    }

    const overrides: Parameters<typeof buildRichItemFromMedicine>[1] = {};
    if (parsedSyntax.mode === 'xyz') {
      overrides.timesPerDay = parsedSyntax.timesPerDay;
      overrides.dosePerTime = parsedSyntax.dosePerTime;
      overrides.days = parsedSyntax.days;
    } else if (parsedSyntax.mode === 'qty') {
      overrides.quantity = parsedSyntax.quantity;
    }

    const rich = buildRichItemFromMedicine(med, overrides);
    setActiveEditor(rich);
    setEditingDraftId(null);
    setShowQuickNoteMenu(false);
    setMedQuery('');
    setSearchFocused(false);
  }

  function updateEditor(updater: (prev: RichDraftRxItem) => RichDraftRxItem) {
    setActiveEditor((prev) => {
      if (!prev) return null;
      const updated = updater(prev);
      const derived = deriveBytFields(
        updated.courses,
        updated.routeLabel,
        updated.doseUnit,
        updated.note,
      );
      return { ...updated, ...derived };
    });
  }

  function handleEditorRouteChange(routeCode: string) {
    const opt = ROUTE_OPTIONS.find((r) => r.code === routeCode);
    if (!opt) return;
    updateEditor((prev) => ({
      ...prev,
      routeCode: opt.code,
      routeLabel: opt.label,
      eyeSide: opt.eyeSide,
      doseUnit: inferDoseUnit(opt, prev.unit, prev.dosageForm),
    }));
  }

  function updateCourse(courseId: string, updater: (c: RegimenCourse) => RegimenCourse) {
    updateEditor((prev) => {
      const nextCourses = prev.courses.map((c) => (c.id === courseId ? updater(c) : c));
      const recalcQty =
        isOphthalmicTopical(prev.unit, prev.route, prev.dosageForm) ||
        isPackOrContainerUnit(prev.unit)
          ? prev.quantity
          : calculateSuggestedQuantity(nextCourses, prev.unit, prev.route, prev.dosageForm);
      return { ...prev, courses: nextCourses, quantity: recalcQty };
    });
  }

  function handleAddCourse() {
    updateEditor((prev) => {
      const last = prev.courses[prev.courses.length - 1];
      const nextStart = last ? addDaysIso(last.startDate, Math.max(1, last.days)) : todayIsoDate();
      const nextTimes = last ? Math.max(1, last.timesPerDay - 1) : 2;
      const newCourse = createCourse({
        mode: 'CONTINUOUS',
        dosePerTime: last?.dosePerTime || 1,
        timesPerDay: nextTimes,
        days: last?.days || 7,
        startDate: nextStart,
      });
      const nextCourses = [...prev.courses, newCourse];
      const recalcQty =
        isOphthalmicTopical(prev.unit, prev.route, prev.dosageForm) ||
        isPackOrContainerUnit(prev.unit)
          ? prev.quantity
          : calculateSuggestedQuantity(nextCourses, prev.unit, prev.route, prev.dosageForm);
      return { ...prev, courses: nextCourses, quantity: recalcQty };
    });
  }

  function handleCommitEditorToDraft() {
    if (!activeEditor) return;
    const editorSnapshot = activeEditor;
    const editIdSnapshot = editingDraftId;
    const { nextItems, updatedExisting } = mergeEditorIntoDrafts(
      draftItems,
      editorSnapshot,
      editIdSnapshot,
    );
    setDraftItems(nextItems);
    if (!editIdSnapshot && updatedExisting) {
      onNotify('ok', `Đã cập nhật thuốc "${editorSnapshot.medicineName}" trong đơn thuốc mới`);
    }

    setActiveEditor(null);
    setEditingDraftId(null);
    setShowQuickNoteMenu(false);
    setTimeout(() => {
      medSearchRef.current?.focus();
      setSearchFocused(true);
    }, 40);
  }

  function handleEditDraftItem(item: RichDraftRxItem) {
    setLeftTab('prescribe');
    setActiveEditor({
      ...item,
      courses: item.courses.map((c) => ({
        ...c,
        slots: c.slots.map((s) => ({ ...s })),
      })),
    });
    setEditingDraftId(item.id);
    setOpenMenuItemId(null);
  }

  function handleRemoveDraftItem(id: string) {
    setDraftItems((prev) => prev.filter((item) => item.id !== id));
    if (editingDraftId === id) {
      setActiveEditor(null);
      setEditingDraftId(null);
    }
    setOpenMenuItemId(null);
  }

  function handleSaveCurrentAsTemplate() {
    const trimmed = newTemplateName.trim();
    if (!trimmed) {
      onNotify('err', 'Vui lòng nhập tên toa mẫu');
      return;
    }
    if (effectiveDraftItems.length === 0) {
      onNotify('err', 'Vui lòng thêm ít nhất 1 thuốc vào đơn trước khi tạo toa mẫu');
      return;
    }

    const newTpl: SavedRxTemplate = {
      id: nextUid('tpl'),
      name: trimmed,
      description: `${effectiveDraftItems.length} thuốc • ${effectiveDraftItems.map((i) => i.medicineName).join(', ')}`,
      advice: advice.trim() || undefined,
      createdAt: new Date().toISOString(),
      items: effectiveDraftItems.map((item) => ({
        medicineId: item.medicineId,
        medicineName: item.medicineName,
        searchKeyword: item.medicineName,
        quantity: item.quantity,
        routeCode: item.routeCode,
        dosePerTime: item.courses[0]?.dosePerTime || 1,
        timesPerDay: item.courses[0]?.timesPerDay || 2,
        days: item.days,
        note: item.note || undefined,
      })),
    };

    const next = [newTpl, ...templates];
    setTemplates(next);
    saveTemplatesToStorage(next);
    setCreatingTemplate(false);
    setNewTemplateName('');
    onNotify('ok', `Đã lưu toa mẫu "${trimmed}"`);
  }

  async function handleApplyTemplate(tpl: SavedRxTemplate) {
    setApplyingTemplateId(tpl.id);
    try {
      const resolvedItems: RichDraftRxItem[] = [];
      const missingNames: string[] = [];

      for (const item of tpl.items) {
        const keyword = item.searchKeyword || item.medicineName;
        const { data } = await apiClient.get<MedicineItem[]>('/catalogs/medicines', {
          params: { search: keyword, isActive: true, limit: 5 },
        });
        const matched =
          (item.medicineId ? data.find((m) => m.id === item.medicineId) : undefined) || data[0];
        if (matched) {
          resolvedItems.push(
            buildRichItemFromMedicine(matched, {
              timesPerDay: item.timesPerDay,
              dosePerTime: item.dosePerTime,
              days: item.days,
              quantity: item.quantity,
              routeCode: item.routeCode,
              note: item.note,
            }),
          );
        } else {
          missingNames.push(item.medicineName);
        }
      }

      if (resolvedItems.length > 0) {
        setDraftItems((prev) => {
          const existingIds = new Set(prev.map((p) => p.medicineId));
          const unique = resolvedItems.filter((r) => !existingIds.has(r.medicineId));
          return [...prev, ...unique];
        });
        if (tpl.advice && !advice.trim()) {
          setAdvice(tpl.advice);
        }
        onNotify(
          'ok',
          missingNames.length > 0
            ? `Đã áp dụng ${resolvedItems.length} thuốc từ toa mẫu (không tìm thấy trong kho: ${missingNames.join(', ')})`
            : `Đã áp dụng toa mẫu "${tpl.name}" (${resolvedItems.length} thuốc)`,
        );
        setLeftTab('prescribe');
      } else {
        onNotify(
          'err',
          `Không tìm thấy thuốc phù hợp trong danh mục kho cho toa mẫu "${tpl.name}". Hãy kiểm tra danh mục thuốc.`,
        );
      }
    } catch {
      onNotify('err', 'Không thể tải danh mục thuốc để áp dụng toa mẫu');
    } finally {
      setApplyingTemplateId(null);
    }
  }

  function handleDeleteTemplate(id: string) {
    const next = templates.filter((t) => t.id !== id);
    setTemplates(next);
    saveTemplatesToStorage(next);
  }

  // Combine committed draft items + currently open editor item (if any) so no selected medicine is ever dropped
  const effectiveDraftItems = useMemo(
    () => mergeEditorIntoDrafts(draftItems, activeEditor, editingDraftId).nextItems,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [draftItems, activeEditor, editingDraftId],
  );

  // Overall draft summaries
  const draftTotalAmount = useMemo(
    () => effectiveDraftItems.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0),
    [effectiveDraftItems],
  );

  const overallDateRange = useMemo(() => {
    if (effectiveDraftItems.length === 0) return '';
    let minStart = effectiveDraftItems[0].courses[0]?.startDate || todayIsoDate();
    let maxEnd = addDaysIso(minStart, Math.max(1, effectiveDraftItems[0].days) - 1);
    for (const item of effectiveDraftItems) {
      const start = item.courses[0]?.startDate || todayIsoDate();
      const end = addDaysIso(start, Math.max(1, item.days) - 1);
      if (start < minStart) minStart = start;
      if (end > maxEnd) maxEnd = end;
    }
    return `${formatIsoToVi(minStart)} - ${formatIsoToVi(maxEnd)}`;
  }, [effectiveDraftItems]);

  const maxTreatmentDays = useMemo(() => {
    if (effectiveDraftItems.length === 0) return 7;
    return Math.max(...effectiveDraftItems.map((i) => Math.max(1, i.days)));
  }, [effectiveDraftItems]);

  const activeExistingPrescriptions = useMemo(
    () => existingPrescriptions.filter((rx) => rx.status === 'ACTIVE'),
    [existingPrescriptions],
  );

  const activeUsingMedicineCount = useMemo(
    () => activeExistingPrescriptions.reduce((sum, rx) => sum + rx.items.length, 0),
    [activeExistingPrescriptions],
  );

  // STRICT BYT PRE-VALIDATION
  const validationErrors = useMemo(() => {
    const errors: string[] = [];
    if (icd10Codes.length === 0) {
      errors.push('Thiếu mã chẩn đoán ICD-10 (nhấn "Sửa chẩn đoán" để chọn)');
    }
    if (effectiveDraftItems.length === 0) {
      errors.push('Chưa có thuốc nào trong Đơn thuốc mới');
    }
    if (patient.isUnder72Months) {
      if (!guardian.full_name.trim() || !guardian.cccd.trim() || !guardian.phone.trim()) {
        errors.push(
          `Bệnh nhi ${patient.ageMonths} tháng (< 72 tháng) bắt buộc nhập đầy đủ Tên, CCCD & SĐT Người giám hộ`,
        );
      }
      if (!patientWeightKg || Number(patientWeightKg) <= 0) {
        errors.push('Bệnh nhi < 72 tháng bắt buộc nhập Cân nặng (kg)');
      }
    }
    if (recreateTarget && !cancelReason.trim()) {
      errors.push('Bắt buộc nhập lý do hủy đơn cũ để kê lại đơn mới');
    }
    return errors;
  }, [icd10Codes, effectiveDraftItems, patient, guardian, patientWeightKg, recreateTarget, cancelReason]);

  const extractErr = (err: unknown) => {
    const msg = (err as { response?: { data?: { message?: string | string[] } } })?.response?.data
      ?.message;
    return Array.isArray(msg) ? msg.join(', ') : msg || 'Có lỗi xảy ra';
  };

  async function handleSubmitPrescription() {
    if (validationErrors.length > 0) {
      onNotify('err', validationErrors[0]);
      return;
    }

    setSubmitting(true);
    try {
      const hasGuardian =
        guardian.full_name.trim() && guardian.cccd.trim() && guardian.phone.trim();
      const computedFollowUpDate = enableFollowUp
        ? addDaysIso(todayIsoDate(), Math.max(1, followUpDays))
        : undefined;

      const commonPayload = {
        icd10Codes,
        items: effectiveDraftItems.map((i) => ({
          medicineId: i.medicineId,
          quantity: Number(i.quantity),
          dosageMorning: i.dosageMorning,
          dosageNoon: i.dosageNoon,
          dosageAfternoon: i.dosageAfternoon,
          dosageEvening: i.dosageEvening,
          eyeSide: i.eyeSide,
          usageInstruction: i.usageInstruction,
          days: Number(i.days),
        })),
        guardianInfo: hasGuardian ? guardian : undefined,
        patientWeightKg: patientWeightKg ? Number(patientWeightKg) : undefined,
        treatmentDays: maxTreatmentDays,
        advice: advice.trim() || undefined,
        followUpDate: computedFollowUpDate,
      };

      let createdPrescriptionId: string | null = null;

      if (recreateTarget) {
        const { data } = await apiClient.post(
          `/prescriptions/${recreateTarget.id}/cancel-and-recreate`,
          {
            cancelReason: cancelReason.trim(),
            ...commonPayload,
          },
        );
        createdPrescriptionId = data.newPrescription?.id || null;
        onNotify(
          'ok',
          data.nationalSyncEnabled === false
            ? `Đã hủy đơn cũ ${data.cancelledCode} & tạo đơn mới ${data.newPrescription.nationalPrescriptionCode} (chế độ đẩy đơn QG đang TẮT)`
            : `Đã hủy đơn cũ ${data.cancelledCode} trên cổng BYT & sinh đơn mới ${data.newPrescription.nationalPrescriptionCode}!`,
        );
        setRecreateTarget(null);
        setCancelReason('');
      } else {
        const { data } = await apiClient.post('/prescriptions', {
          visitId,
          ...commonPayload,
        });
        createdPrescriptionId = data.id || null;
        onNotify(
          'ok',
          data.nationalSyncEnabled === false
            ? `Cho thuốc thành công! Mã đơn: ${data.nationalPrescriptionCode} (chế độ đẩy đơn QG đang TẮT — chỉ lưu nội bộ)`
            : `Cho thuốc thành công! Mã đơn quốc gia: ${data.nationalPrescriptionCode} (đang đẩy ngầm lên donthuocquocgia.vn)`,
        );
      }

      setDraftItems([]);
      setActiveEditor(null);
      setEditingDraftId(null);
      onCompleted();

      if (printAfterSave && createdPrescriptionId) {
        setPrintRxId(createdPrescriptionId);
      }
    } catch (err) {
      onNotify('err', extractErr(err));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRetrySync(rxId: string) {
    try {
      await apiClient.post(`/prescriptions/${rxId}/retry-sync`);
      onNotify('ok', 'Đã đưa đơn thuốc vào hàng đợi BullMQ để đẩy lại lên donthuocquocgia.vn');
      onCompleted();
    } catch (err) {
      onNotify('err', extractErr(err));
    }
  }

  async function handleCancelOnly(rx: ExistingPrescription) {
    const reason = window.prompt(
      `Nhập lý do hủy đơn ${rx.nationalPrescriptionCode} (sẽ gọi API hủy trên cổng BYT nếu đã SUCCESS):`,
    );
    if (!reason?.trim()) return;
    try {
      await apiClient.post(`/prescriptions/${rx.id}/cancel`, { reason: reason.trim() });
      onNotify('ok', `Đã hủy đơn ${rx.nationalPrescriptionCode} thành công`);
      onCompleted();
    } catch (err) {
      onNotify('err', extractErr(err));
    }
  }

  function startRecreateFlow(rx: ExistingPrescription) {
    setRecreateTarget(rx);
    setCancelReason('');
    setAdvice(rx.advice || '');
    setDraftItems(
      rx.items.map((item) => {
        const routeOpt =
          ROUTE_OPTIONS.find((r) => r.eyeSide === (item.eyeSide as EyeSide)) ||
          inferDefaultRouteOption(item.unit);
        const doseUnit = inferDoseUnit(routeOpt, item.unit);
        const m = Number(item.dosageMorning) || 0;
        const n = Number(item.dosageNoon) || 0;
        const a = Number(item.dosageAfternoon) || 0;
        const e = Number(item.dosageEvening) || 0;
        const times = [m, n, a, e].filter((x) => x > 0).length || 2;
        const dosePerTime = [m, n, a, e].find((x) => x > 0) || 1;
        const days = item.days || 7;
        const course = createCourse({
          mode: 'CONTINUOUS',
          dosePerTime,
          timesPerDay: times,
          days,
          startDate: todayIsoDate(),
        });
        return {
          id: nextUid('draft'),
          medicineId: item.medicineId,
          medicineName: item.medicineName,
          nationalDrugCode: item.nationalDrugCode,
          unit: item.unit,
          unitPrice: 0,
          quantity: Number(item.quantity),
          routeCode: routeOpt.code,
          routeLabel: routeOpt.label,
          eyeSide: routeOpt.eyeSide,
          doseUnit,
          courses: [course],
          note: '',
          dosageMorning: item.dosageMorning || '0',
          dosageNoon: item.dosageNoon || '0',
          dosageAfternoon: item.dosageAfternoon || '0',
          dosageEvening: item.dosageEvening || '0',
          days,
          usageInstruction: item.usageInstruction,
        };
      }),
    );
    setLeftTab('prescribe');
  }

  const wrapperClass = isFullscreen
    ? 'fixed inset-0 z-50 flex flex-col bg-[#F4F7F9] overflow-hidden'
    : embedded
      ? 'flex flex-col overflow-hidden rounded-xl border border-[#DCEBF0] bg-[#F4F7F9]'
      : 'flex flex-col overflow-hidden rounded-2xl border border-[#DCEBF0] bg-[#F4F7F9] shadow-xs';

  return (
    <div className={wrapperClass}>
      {/* ===================================================================== */}
      {/* TOP BAR (Kê đơn + Chi phí chỉ định + Thông tin BN + Toàn màn hình)     */}
      {/* ===================================================================== */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-[#0D9488] bg-white px-4 py-2.5">
        <div className="flex items-center gap-2.5">
          <h3 className="text-base font-bold text-slate-900">Kê đơn</h3>
          <span className="hidden rounded-full bg-teal-50 px-2 py-0.5 text-[11px] font-medium text-teal-700 sm:inline-block">
            Phím tắt <kbd className="font-mono font-bold">F4</kbd>
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs">
          <div className="flex items-center gap-3 border-r border-slate-200 pr-3">
            <div className="text-right leading-tight">
              <div className="text-[10px] font-medium text-slate-400 uppercase">Chỉ định lần này</div>
              <div className="font-bold text-slate-800 tabular-nums">
                Bệnh nhân{' '}
                <span className={draftTotalAmount > 0 ? 'text-teal-700' : 'text-slate-700'}>
                  {draftTotalAmount > 0 ? `+ ${draftTotalAmount.toLocaleString('vi-VN')}đ` : '0đ'}
                </span>
              </div>
            </div>
          </div>

          {roomName && (
            <span className="hidden rounded-full border border-teal-500 bg-teal-50/50 px-2.5 py-0.5 text-[11px] font-semibold text-teal-800 md:inline-block">
              {roomName}
            </span>
          )}

          <div className="hidden text-right leading-tight sm:block">
            <div className="text-xs font-bold text-slate-900">{patient.fullName}</div>
            <div className="text-[11px] text-slate-500">
              <span className="font-semibold text-teal-700">{patient.patientCode}</span> •{' '}
              {formatGenderDob(patient)}
            </div>
          </div>

          <button
            type="button"
            onClick={() => setIsFullscreen((prev) => !prev)}
            title={isFullscreen ? 'Thu gọn khung kê đơn (Esc)' : 'Mở rộng toàn màn hình'}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 text-xs font-medium text-slate-600 transition hover:border-teal-400 hover:bg-teal-50 hover:text-teal-700"
          >
            {isFullscreen ? (
              <>
                <Minimize2 className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Thu gọn</span>
              </>
            ) : (
              <>
                <Maximize2 className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Toàn màn hình</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* ===================================================================== */}
      {/* DIAGNOSIS STRIP (Chẩn đoán của tôi + Sửa chẩn đoán)                   */}
      {/* ===================================================================== */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white px-4 py-2.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
        <div className="min-w-0 flex-1 space-y-1">
          <div className="text-[11px] font-semibold text-slate-500">Chẩn đoán của tôi</div>
          {icd10Codes.length > 0 ? (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              {icd10Codes.map((entry, idx) => {
                const sideMeta = getDiagnosisEyeSideMeta(entry.eye_side);
                return (
                  <div
                    key={`${getDiagnosisEntryKey(entry)}-${idx}`}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-800"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0 fill-emerald-500 text-white" />
                    {sideMeta && (
                      <span
                        className={`rounded border px-1.5 py-0.5 text-[10px] font-bold ${sideMeta.badgeClass}`}
                      >
                        {sideMeta.label}
                      </span>
                    )}
                    <span>
                      {entry.code} - {entry.name}
                    </span>
                    {entry.is_primary && (
                      <span className="rounded bg-amber-100 px-1 py-0.5 text-[10px] font-bold text-amber-800">
                        Chính
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
              Chưa chọn mã chẩn đoán ICD-10 (bắt buộc trước khi cho thuốc theo chuẩn BYT)
            </div>
          )}
        </div>

        {onEditDiagnosis && (
          <button
            type="button"
            onClick={() => {
              if (isFullscreen) setIsFullscreen(false);
              onEditDiagnosis();
            }}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-teal-600 bg-white px-3 py-1.5 text-xs font-semibold text-teal-700 transition hover:bg-teal-50"
          >
            <Edit3 className="h-3.5 w-3.5" />
            Sửa chẩn đoán
          </button>
        )}
      </div>

      {/* ===================================================================== */}
      {/* CANCEL & RECREATE BANNER / PEDIATRIC GUARDIAN BANNER                  */}
      {/* ===================================================================== */}
      {recreateTarget && (
        <div className="mx-3 mt-3 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs">
          <div className="flex items-center justify-between font-bold text-amber-900">
            <span>
              Chế độ HỦY &amp; KÊ LẠI ĐƠN MỚI (Thay thế đơn {recreateTarget.nationalPrescriptionCode})
            </span>
            <button
              type="button"
              onClick={() => {
                setRecreateTarget(null);
                setDraftItems([]);
              }}
              className="text-amber-800 underline"
            >
              Thoát chế độ kê lại
            </button>
          </div>
          <p className="mt-1 text-amber-800">
            Hệ thống sẽ gọi API hủy đơn cũ trên cổng BYT, sau đó sinh mã 14 ký tự mới và đẩy đơn mới.
          </p>
          <input
            value={cancelReason}
            onChange={(e) => setCancelReason(e.target.value)}
            placeholder="Nhập lý do hủy đơn cũ (BẮT BUỘC)..."
            className="mt-2 w-full rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs"
          />
        </div>
      )}

      {patient.isUnder72Months && (
        <div className="mx-3 mt-3 rounded-lg border border-amber-300 bg-amber-50/90 p-3">
          <div className="mb-2 flex items-center gap-1.5 text-xs font-bold text-amber-900">
            <Baby className="h-4 w-4" />
            Bắt buộc theo BYT (Bệnh nhi {patient.ageMonths} tháng &lt; 72 tháng): Thông tin Người giám hộ &amp; Cân nặng
          </div>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            <input
              placeholder="Họ tên người giám hộ *"
              value={guardian.full_name}
              onChange={(e) => setGuardian({ ...guardian, full_name: e.target.value })}
              className="rounded-lg border border-amber-300 bg-white px-2.5 py-1.5 text-xs"
            />
            <input
              placeholder="Số CCCD giám hộ *"
              value={guardian.cccd}
              onChange={(e) => setGuardian({ ...guardian, cccd: e.target.value })}
              className="rounded-lg border border-amber-300 bg-white px-2.5 py-1.5 text-xs"
            />
            <input
              placeholder="SĐT người giám hộ *"
              value={guardian.phone}
              onChange={(e) => setGuardian({ ...guardian, phone: e.target.value })}
              className="rounded-lg border border-amber-300 bg-white px-2.5 py-1.5 text-xs"
            />
            <input
              type="number"
              step="0.1"
              placeholder="Cân nặng (kg) *"
              value={patientWeightKg}
              onChange={(e) => setPatientWeightKg(e.target.value)}
              className="rounded-lg border border-amber-300 bg-white px-2.5 py-1.5 text-xs"
            />
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* 2-COLUMN CLINICAL PRESCRIBING WORKBENCH                               */}
      {/* ===================================================================== */}
      <div
        className={`grid flex-1 grid-cols-1 gap-3 p-3 xl:grid-cols-12 ${
          isFullscreen ? 'min-h-0 overflow-y-auto' : ''
        }`}
      >
        {/* ----------------------------------------------------------------- */}
        {/* LEFT COLUMN (xl:col-span-5): Cho thuốc | Toa mẫu | Lịch sử         */}
        {/* ----------------------------------------------------------------- */}
        <div className="flex flex-col rounded-xl border border-slate-200/90 bg-white shadow-2xs xl:col-span-5">
          {/* Tabs Header */}
          <div className="flex items-center justify-between border-b border-slate-200 px-3 pt-1">
            <div className="flex items-center gap-4">
              {(
                [
                  { key: 'prescribe', label: 'Cho thuốc' },
                  { key: 'templates', label: 'Toa mẫu' },
                  { key: 'history', label: 'Lịch sử' },
                ] as { key: LeftTabKey; label: string }[]
              ).map((tab) => {
                const active = leftTab === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setLeftTab(tab.key)}
                    className={`border-b-2 py-2.5 text-xs font-bold transition ${
                      active
                        ? 'border-[#0D9488] text-[#0D9488]'
                        : 'border-transparent text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              title="Hỗ trợ cú pháp nhanh: Tên thuốc /XYZ (X lần/ngày, Y đơn vị/lần, Z ngày)"
              onClick={() => {
                setLeftTab('prescribe');
                setActiveEditor(null);
                setEditingDraftId(null);
                medSearchRef.current?.focus();
              }}
              className="rounded p-1 text-teal-600 transition hover:bg-teal-50"
            >
              <Zap className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* TAB 1: CHO THUỐC */}
          {leftTab === 'prescribe' && (
            <div className="flex flex-1 flex-col p-3">
              {/* Filter + Search Input */}
              <div ref={medSearchContainerRef} className="relative">
                <div className="flex items-center overflow-hidden rounded-lg border border-slate-300 bg-white focus-within:border-[#0D9488] focus-within:ring-2 focus-within:ring-teal-100">
                  <select
                    value={categoryFilter}
                    onChange={(e) => setCategoryFilter(e.target.value as CategoryFilterKey)}
                    className="border-r border-slate-200 bg-slate-50/70 px-2.5 py-2 text-xs font-medium text-slate-700 outline-none"
                  >
                    {CATEGORY_FILTERS.map((f) => (
                      <option key={f.key} value={f.key}>
                        {f.label}
                      </option>
                    ))}
                  </select>
                  <input
                    ref={medSearchRef}
                    value={medQuery}
                    onFocus={() => setSearchFocused(true)}
                    onClick={() => setSearchFocused(true)}
                    onChange={(e) => {
                      setMedQuery(e.target.value);
                      setSearchFocused(true);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && filteredMedResults.length > 0) {
                        e.preventDefault();
                        handleSelectMedicineFromSearch(filteredMedResults[0]);
                      } else if (e.key === 'Escape') {
                        setSearchFocused(false);
                      }
                    }}
                    placeholder="Nhập tên biệt dược, hoạt chất hoặc cú pháp /XYZ..."
                    className="w-full px-2.5 py-2 text-xs text-slate-900 outline-none placeholder:text-slate-400"
                  />
                  {medQuery && (
                    <button
                      type="button"
                      onClick={() => {
                        setMedQuery('');
                        setSearchFocused(true);
                        medSearchRef.current?.focus();
                      }}
                      className="p-1.5 text-slate-400 hover:text-slate-600"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                  <Search className="mr-2.5 h-4 w-4 shrink-0 text-[#0D9488]" />
                </div>

                {/* Live quick-syntax badge */}
                {parsedSyntax.mode !== 'none' && parsedSyntax.summary && (
                  <div className="mt-1.5 flex items-center gap-1.5 rounded-md bg-teal-50 px-2.5 py-1 text-[11px] font-semibold text-teal-800">
                    <Sparkles className="h-3 w-3 shrink-0 text-teal-600" />
                    Cú pháp nhanh: {parsedSyntax.summary} — chọn thuốc bên dưới để áp dụng ngay
                  </div>
                )}

                {/* Autocomplete Dropdown */}
                {searchFocused && (
                  <div className="absolute z-30 mt-1 max-h-64 w-full overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-xl">
                    {searchingMeds ? (
                      <div className="px-3 py-3 text-center text-xs text-slate-400">
                        Đang tìm thuốc...
                      </div>
                    ) : filteredMedResults.length === 0 ? (
                      <div className="px-3 py-3 text-center text-xs text-slate-400">
                        {parsedSyntax.searchTerm
                          ? `Không tìm thấy thuốc khớp "${parsedSyntax.searchTerm}"`
                          : 'Không có thuốc khả dụng trong danh mục'}
                      </div>
                    ) : (
                      filteredMedResults.map((m) => {
                        const alreadyInDraft = effectiveDraftItems.some(
                          (item) => item.medicineId === m.id,
                        );
                        return (
                          <button
                            key={m.id}
                            type="button"
                            onMouseDown={(e) => {
                              e.preventDefault();
                              handleSelectMedicineFromSearch(m);
                            }}
                            className="flex w-full items-center justify-between gap-2 border-b border-slate-100 px-3 py-2 text-left text-xs last:border-b-0 hover:bg-teal-50/70"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="truncate font-bold text-slate-900">
                                  {m.name}
                                  {m.concentration ? ` ${m.concentration}` : ''}
                                </span>
                                {alreadyInDraft && (
                                  <span className="shrink-0 rounded bg-teal-100 px-1.5 py-0.5 text-[9px] font-bold text-teal-800">
                                    Đã trong toa
                                  </span>
                                )}
                              </div>
                              <div className="truncate text-[11px] text-slate-500">
                                {m.activeIngredient} • {m.unit}
                              </div>
                              <div className="font-mono text-[10px] text-teal-700">
                                Mã BYT: {m.nationalDrugCode}
                              </div>
                            </div>
                            <div className="shrink-0 text-right">
                              <div className="font-bold text-slate-800 tabular-nums">
                                {Number(m.unitPrice).toLocaleString('vi-VN')}đ
                              </div>
                              <div className="text-[10px] text-slate-500">
                                Tồn: <strong className="text-slate-700">{m.stockQuantity}</strong>
                              </div>
                            </div>
                          </button>
                        );
                      })
                    )}
                  </div>
                )}
              </div>

              {/* ============================================================= */}
              {/* STATE A: ACTIVE MEDICINE EDITOR CARD (Matches Image 1!)       */}
              {/* ============================================================= */}
              {activeEditor ? (
                <div className="mt-3 flex flex-1 flex-col space-y-3">
                  {/* Drug Name + Alert Badges + Quantity Stepper + Route Select */}
                  <div className="rounded-xl border border-slate-200 bg-white p-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-bold text-slate-900">
                          {activeEditor.medicineName}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          ({activeEditor.activeIngredient || activeEditor.nationalDrugCode}
                          {activeEditor.concentration ? ` ${activeEditor.concentration}` : ''})
                        </div>
                        <div className="mt-1.5 flex flex-wrap items-center gap-1">
                          {isHighAlertMedicine(
                            activeEditor.drugType,
                            activeEditor.activeIngredient,
                          ) && (
                            <span className="inline-flex items-center gap-1 rounded bg-rose-50 px-1.5 py-0.5 text-[10px] font-bold text-rose-700 ring-1 ring-rose-200">
                              <AlertCircle className="h-2.5 w-2.5" />
                              High Alert:{' '}
                              {activeEditor.drugType === 'ANTIBIOTIC'
                                ? 'K'
                                : activeEditor.drugType === 'NARCOTIC'
                                  ? 'N'
                                  : 'H'}
                            </span>
                          )}
                          {isLasaMedicine(
                            activeEditor.drugType,
                            activeEditor.unit,
                            activeEditor.medicineName,
                          ) && (
                            <span className="rounded bg-amber-300 px-1.5 py-0.5 text-[10px] font-extrabold text-amber-950">
                              LASA
                            </span>
                          )}
                          {activeEditor.stockQuantity !== undefined && (
                            <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                              Tồn: {activeEditor.stockQuantity}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Quantity Stepper + Close */}
                      <div className="shrink-0">
                        <div className="mb-1 flex items-center justify-between gap-2">
                          <span className="text-[11px] font-medium text-slate-500">
                            Nhập số lượng
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setActiveEditor(null);
                              setEditingDraftId(null);
                            }}
                            title="Đóng thuốc đang chọn"
                            className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>

                        <div className="flex items-center rounded-lg border border-slate-200 bg-slate-50/70">
                          <button
                            type="button"
                            onClick={() =>
                              updateEditor((p) => ({
                                ...p,
                                quantity: Math.max(1, Number(p.quantity) - 1),
                              }))
                            }
                            className="px-2 py-1.5 text-slate-500 hover:text-teal-700"
                          >
                            <Minus className="h-3 w-3" />
                          </button>
                          <input
                            type="number"
                            min={1}
                            step="1"
                            value={activeEditor.quantity}
                            onChange={(e) =>
                              updateEditor((p) => ({
                                ...p,
                                quantity: Math.max(1, Number(e.target.value) || 1),
                              }))
                            }
                            className="w-10 bg-transparent text-center text-xs font-bold text-slate-900 outline-none tabular-nums"
                          />
                          <span className="pr-1 text-[11px] text-slate-500">
                            {activeEditor.unit}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              updateEditor((p) => ({
                                ...p,
                                quantity: Number(p.quantity) + 1,
                              }))
                            }
                            className="px-2 py-1.5 text-slate-500 hover:text-teal-700"
                          >
                            <Plus className="h-3 w-3" />
                          </button>
                        </div>

                        {/* Route / Eye side select */}
                        <select
                          value={activeEditor.routeCode}
                          onChange={(e) => handleEditorRouteChange(e.target.value)}
                          className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs font-medium text-slate-800 outline-none focus:border-[#0D9488]"
                        >
                          {ROUTE_OPTIONS.map((opt) => (
                            <option key={opt.code} value={opt.code}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    {/* Liệu trình dùng thuốc */}
                    <div className="mt-3 space-y-2.5">
                      <div className="text-[11px] font-semibold text-slate-600">
                        Liệu trình dùng thuốc:
                      </div>

                      {activeEditor.courses.map((course) => (
                        <div
                          key={course.id}
                          className="overflow-hidden rounded-lg border border-slate-200 bg-white"
                        >
                          {/* Course mode header */}
                          <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50/80 px-2.5 py-1.5">
                            <select
                              value={course.mode}
                              onChange={(e) =>
                                updateCourse(course.id, (c) => ({
                                  ...c,
                                  mode: e.target.value as RegimenMode,
                                }))
                              }
                              className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-slate-800 outline-none focus:border-[#0D9488]"
                            >
                              {(Object.keys(REGIMEN_MODE_LABELS) as RegimenMode[]).map((m) => (
                                <option key={m} value={m}>
                                  {REGIMEN_MODE_LABELS[m]}
                                </option>
                              ))}
                            </select>

                            {activeEditor.courses.length > 1 && (
                              <button
                                type="button"
                                onClick={() =>
                                  updateEditor((prev) => ({
                                    ...prev,
                                    courses: prev.courses.filter((c) => c.id !== course.id),
                                  }))
                                }
                                title="Xóa liệu trình này"
                                className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>

                          {/* 4-column stepper controls */}
                          <div className="grid grid-cols-2 gap-2 border-b border-slate-200 p-2.5 sm:grid-cols-12">
                            {/* Số giọt/viên / lần */}
                            <div className="sm:col-span-3">
                              <div className="mb-1 text-[10px] font-medium text-slate-500">
                                Số {activeEditor.doseUnit}/lần
                              </div>
                              <div className="flex items-center justify-between rounded-md border border-slate-200 bg-white px-1 py-1">
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateCourse(course.id, (c) => {
                                      const nextDose = Math.max(0.5, Number((c.dosePerTime - (c.dosePerTime <= 1 ? 0.5 : 1)).toFixed(2)));
                                      return {
                                        ...c,
                                        dosePerTime: nextDose,
                                        slots: c.slots.map((s) => ({ ...s, dose: nextDose })),
                                      };
                                    })
                                  }
                                  className="px-1 text-slate-500 hover:text-teal-700"
                                >
                                  <Minus className="h-3 w-3" />
                                </button>
                                <span className="text-xs font-bold text-slate-900 tabular-nums">
                                  {formatDoseNumber(course.dosePerTime)}
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateCourse(course.id, (c) => {
                                      const nextDose = Math.min(20, Number((c.dosePerTime + 1).toFixed(2)));
                                      return {
                                        ...c,
                                        dosePerTime: nextDose,
                                        slots: c.slots.map((s) => ({ ...s, dose: nextDose })),
                                      };
                                    })
                                  }
                                  className="px-1 text-slate-500 hover:text-teal-700"
                                >
                                  <Plus className="h-3 w-3" />
                                </button>
                              </div>
                            </div>

                            {/* Số lần/ngày */}
                            <div className="sm:col-span-3">
                              <div className="mb-1 text-[10px] font-medium text-slate-500">
                                Số lần/ngày
                              </div>
                              <div className="flex items-center justify-between rounded-md border border-slate-200 bg-white px-1 py-1">
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateCourse(course.id, (c) => {
                                      const nextTimes = Math.max(1, c.timesPerDay - 1);
                                      return {
                                        ...c,
                                        timesPerDay: nextTimes,
                                        slots: generateScheduleSlots(nextTimes, c.dosePerTime),
                                      };
                                    })
                                  }
                                  className="px-1 text-slate-500 hover:text-teal-700"
                                >
                                  <Minus className="h-3 w-3" />
                                </button>
                                <span className="text-xs font-bold text-slate-900 tabular-nums">
                                  {course.timesPerDay}
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateCourse(course.id, (c) => {
                                      const nextTimes = Math.min(12, c.timesPerDay + 1);
                                      return {
                                        ...c,
                                        timesPerDay: nextTimes,
                                        slots: generateScheduleSlots(nextTimes, c.dosePerTime),
                                      };
                                    })
                                  }
                                  className="px-1 text-slate-500 hover:text-teal-700"
                                >
                                  <Plus className="h-3 w-3" />
                                </button>
                              </div>
                            </div>

                            {/* Số ngày */}
                            <div className="sm:col-span-2">
                              <div className="mb-1 flex items-center gap-0.5 text-[10px] font-medium text-slate-500">
                                <span>Số ngày</span>
                                <Info className="h-2.5 w-2.5 text-slate-400" />
                              </div>
                              <div className="flex items-center justify-between rounded-md border border-slate-200 bg-white px-1 py-1">
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateCourse(course.id, (c) => ({
                                      ...c,
                                      days: Math.max(1, c.days - 1),
                                    }))
                                  }
                                  className="px-0.5 text-slate-500 hover:text-teal-700"
                                >
                                  <Minus className="h-3 w-3" />
                                </button>
                                <input
                                  type="number"
                                  min={1}
                                  max={90}
                                  value={course.days}
                                  onChange={(e) =>
                                    updateCourse(course.id, (c) => ({
                                      ...c,
                                      days: Math.max(1, Math.min(90, Number(e.target.value) || 1)),
                                    }))
                                  }
                                  className="w-7 bg-transparent text-center text-xs font-bold text-slate-900 outline-none tabular-nums"
                                />
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateCourse(course.id, (c) => ({
                                      ...c,
                                      days: Math.min(90, c.days + 1),
                                    }))
                                  }
                                  className="px-0.5 text-slate-500 hover:text-teal-700"
                                >
                                  <Plus className="h-3 w-3" />
                                </button>
                              </div>
                            </div>

                            {/* Ngày sử dụng */}
                            <div className="col-span-2 sm:col-span-4">
                              <div className="mb-1 text-[10px] font-medium text-slate-500">
                                Ngày sử dụng
                              </div>
                              <label className="relative flex cursor-pointer items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-medium text-slate-700 hover:border-teal-400">
                                <Calendar className="h-3 w-3 shrink-0 text-teal-600" />
                                <span className="truncate tabular-nums">
                                  {formatCourseDateRange(course.startDate, course.days)}
                                </span>
                                <input
                                  type="date"
                                  value={course.startDate}
                                  onChange={(e) => {
                                    if (!e.target.value) return;
                                    updateCourse(course.id, (c) => ({
                                      ...c,
                                      startDate: e.target.value,
                                    }));
                                  }}
                                  className="absolute inset-0 cursor-pointer opacity-0"
                                />
                              </label>
                            </div>
                          </div>

                          {/* CHI TIẾT — Detailed Time-Slot Schedule */}
                          <div className="flex">
                            <div className="flex w-12 shrink-0 items-center justify-center border-r border-slate-100 bg-slate-50/50 text-[10px] font-bold tracking-tight text-slate-400 uppercase">
                              CHI TIẾT
                            </div>
                            <div className="min-w-0 flex-1 divide-y divide-slate-100">
                              {course.slots.map((slot) => (
                                <div
                                  key={slot.id}
                                  className="flex flex-wrap items-center gap-1.5 px-2 py-1.5 text-xs"
                                >
                                  {/* Period select */}
                                  <select
                                    value={slot.period}
                                    onChange={(e) =>
                                      updateCourse(course.id, (c) => ({
                                        ...c,
                                        slots: c.slots.map((s) =>
                                          s.id === slot.id
                                            ? { ...s, period: e.target.value as DosePeriod }
                                            : s,
                                        ),
                                      }))
                                    }
                                    className="w-[68px] rounded border border-slate-200 bg-slate-50 px-1.5 py-1 text-[11px] font-medium text-slate-700 outline-none focus:border-[#0D9488]"
                                  >
                                    <option value="Sáng">Sáng</option>
                                    <option value="Trưa">Trưa</option>
                                    <option value="Chiều">Chiều</option>
                                    <option value="Tối">Tối</option>
                                  </select>

                                  {/* Time picker */}
                                  <div className="flex items-center gap-1 rounded border border-slate-200 bg-white px-1.5 py-0.5">
                                    <Clock className="h-3 w-3 shrink-0 text-teal-600" />
                                    <input
                                      type="time"
                                      value={slot.time}
                                      onChange={(e) => {
                                        const nextTime = e.target.value || slot.time;
                                        updateCourse(course.id, (c) => ({
                                          ...c,
                                          slots: c.slots.map((s) =>
                                            s.id === slot.id
                                              ? {
                                                  ...s,
                                                  time: nextTime,
                                                  period: classifyPeriodFromTime(nextTime),
                                                }
                                              : s,
                                          ),
                                        }));
                                      }}
                                      className="w-[64px] bg-transparent text-[11px] font-semibold text-slate-800 outline-none tabular-nums"
                                    />
                                  </div>

                                  {/* Slot dose stepper */}
                                  <div className="flex items-center gap-1 rounded border border-slate-200 bg-white px-1 py-0.5">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        updateCourse(course.id, (c) => ({
                                          ...c,
                                          slots: c.slots.map((s) =>
                                            s.id === slot.id
                                              ? {
                                                  ...s,
                                                  dose: Math.max(
                                                    0.5,
                                                    Number(
                                                      (s.dose - (s.dose <= 1 ? 0.5 : 1)).toFixed(2),
                                                    ),
                                                  ),
                                                }
                                              : s,
                                          ),
                                        }))
                                      }
                                      className="px-0.5 text-slate-400 hover:text-teal-700"
                                    >
                                      <Minus className="h-2.5 w-2.5" />
                                    </button>
                                    <span className="min-w-[18px] text-center text-[11px] font-bold text-slate-900 tabular-nums">
                                      {formatDoseNumber(slot.dose)}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        updateCourse(course.id, (c) => ({
                                          ...c,
                                          slots: c.slots.map((s) =>
                                            s.id === slot.id
                                              ? { ...s, dose: Math.min(20, s.dose + 1) }
                                              : s,
                                          ),
                                        }))
                                      }
                                      className="px-0.5 text-slate-400 hover:text-teal-700"
                                    >
                                      <Plus className="h-2.5 w-2.5" />
                                    </button>
                                  </div>

                                  <span className="text-[11px] text-slate-500">
                                    {activeEditor.doseUnit}
                                  </span>

                                  <button
                                    type="button"
                                    onClick={() =>
                                      updateCourse(course.id, (c) => {
                                        if (c.slots.length <= 1) return c;
                                        const nextSlots = c.slots.filter((s) => s.id !== slot.id);
                                        return {
                                          ...c,
                                          timesPerDay: nextSlots.length,
                                          slots: nextSlots,
                                        };
                                      })
                                    }
                                    disabled={course.slots.length <= 1}
                                    title="Xóa cữ thuốc này"
                                    className="ml-auto text-slate-300 hover:text-rose-500 disabled:opacity-30"
                                  >
                                    <XCircle className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              ))}

                              {/* Thêm liều dùng */}
                              <button
                                type="button"
                                onClick={() =>
                                  updateCourse(course.id, (c) => {
                                    const lastSlot = c.slots[c.slots.length - 1];
                                    const defaultTime = lastSlot?.time === '21:00' ? '22:00' : '21:00';
                                    const nextSlots = [
                                      ...c.slots,
                                      {
                                        id: nextUid('slot'),
                                        period: classifyPeriodFromTime(defaultTime),
                                        time: defaultTime,
                                        dose: c.dosePerTime,
                                      },
                                    ];
                                    return {
                                      ...c,
                                      timesPerDay: nextSlots.length,
                                      slots: nextSlots,
                                    };
                                  })
                                }
                                className="w-full bg-slate-50/70 py-1.5 text-center text-[11px] font-semibold text-slate-600 transition hover:bg-teal-50 hover:text-teal-700"
                              >
                                Thêm liều dùng
                              </button>
                            </div>
                          </div>
                        </div>
                      ))}

                      {/* + Thêm liệu trình */}
                      <button
                        type="button"
                        onClick={handleAddCourse}
                        className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white py-2 text-xs font-semibold text-[#0D9488] transition hover:border-teal-300 hover:bg-teal-50/50"
                      >
                        <PlusCircle className="h-3.5 w-3.5" />
                        Thêm liệu trình
                      </button>
                    </div>
                  </div>

                  {/* Ghi chú + Thêm vào toa */}
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-semibold text-slate-600">Ghi chú</div>
                    <div className="flex items-start gap-2">
                      <div className="relative flex-1">
                        <textarea
                          rows={2}
                          value={activeEditor.note}
                          onChange={(e) =>
                            updateEditor((prev) => ({ ...prev, note: e.target.value }))
                          }
                          placeholder="Nhập ghi chú"
                          className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800 outline-none focus:border-[#0D9488]"
                        />
                        {showQuickNoteMenu && (
                          <div className="absolute bottom-full left-0 z-20 mb-1 w-full rounded-lg border border-slate-200 bg-white p-1.5 shadow-lg">
                            <div className="mb-1 px-1.5 text-[10px] font-bold text-slate-400 uppercase">
                              Ghi chú nhanh nhãn khoa
                            </div>
                            {QUICK_ITEM_NOTES.map((snippet) => (
                              <button
                                key={snippet}
                                type="button"
                                onClick={() => {
                                  updateEditor((prev) => ({
                                    ...prev,
                                    note: prev.note.trim()
                                      ? `${prev.note.trim()}; ${snippet}`
                                      : snippet,
                                  }));
                                  setShowQuickNoteMenu(false);
                                }}
                                className="block w-full rounded px-2 py-1 text-left text-[11px] text-slate-700 hover:bg-teal-50 hover:text-teal-800"
                              >
                                + {snippet}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => setShowQuickNoteMenu((prev) => !prev)}
                        title="Chọn nhanh câu ghi chú mẫu"
                        className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-2 text-xs font-serif font-bold text-slate-600 hover:border-teal-400 hover:text-teal-700"
                      >
                        TT
                      </button>

                      <button
                        type="button"
                        onClick={handleCommitEditorToDraft}
                        className="shrink-0 rounded-lg bg-[#0D9488] px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-[#0F766E]"
                      >
                        {editingDraftId ? 'Cập nhật thuốc' : 'Thêm vào toa'}
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                /* ============================================================= */
                /* STATE B: QUICK-SYNTAX GUIDE (Matches Image 2!)                */
                /* ============================================================= */
                <div className="mt-4 flex-1 space-y-4 px-1 text-xs text-slate-600">
                  <div>
                    <div className="mb-1.5 text-[11px] font-medium text-slate-500">
                      Cú pháp cho thuốc
                    </div>
                    <div className="inline-block rounded-md bg-teal-50 px-3 py-1 font-bold text-teal-800 ring-1 ring-teal-200/70">
                      Tên thuốc /XYZ
                    </div>
                    <div className="mt-2.5 space-y-1.5 text-[11px]">
                      <div className="flex items-start gap-2">
                        <span className="w-20 shrink-0 font-bold text-teal-700">Tên thuốc</span>
                        <span className="text-slate-600">đúng hoặc gần đúng tên thuốc</span>
                      </div>
                      <div className="flex items-start gap-2">
                        <span className="w-20 shrink-0 text-center font-bold text-teal-700">X</span>
                        <span className="text-slate-600">
                          số lần sử dụng/ngày (thời gian chia đều trong ngày)
                        </span>
                      </div>
                      <div className="flex items-start gap-2">
                        <span className="w-20 shrink-0 text-center font-bold text-teal-700">Y</span>
                        <span className="text-slate-600">số đơn vị sử dụng/lần sử dụng (Y &lt; 10)</span>
                      </div>
                      <div className="flex items-start gap-2">
                        <span className="w-20 shrink-0 text-center font-bold text-teal-700">Z</span>
                        <span className="text-slate-600">số ngày sử dụng (Z &lt; 31)</span>
                      </div>
                    </div>
                  </div>

                  <div className="border-t border-slate-100 pt-3">
                    <div className="mb-1.5 text-[11px] font-medium text-slate-500">
                      Cú pháp cho thuốc, vật tư theo số lượng
                    </div>
                    <div className="inline-block rounded-md bg-teal-50 px-3 py-1 font-bold text-teal-800 ring-1 ring-teal-200/70">
                      Tên vật tư /N
                    </div>
                    <div className="mt-2 space-y-1 text-[11px]">
                      <div className="flex items-start gap-2">
                        <span className="w-20 shrink-0 font-bold text-teal-700">Tên vật tư</span>
                        <span className="text-slate-600">đúng hoặc gần đúng tên vật tư</span>
                      </div>
                      <div className="flex items-start gap-2">
                        <span className="w-20 shrink-0 text-center font-bold text-teal-700">N</span>
                        <span className="text-slate-600">số lượng</span>
                      </div>
                    </div>
                  </div>

                  <div className="border-t border-slate-100 pt-3 text-[11px] text-slate-500">
                    <div>
                      Ví dụ: gõ <strong className="text-slate-700">&ldquo;cravit /617&rdquo;</strong>{' '}
                      hoặc <strong className="text-slate-700">&ldquo;effe /234&rdquo;</strong> vào
                      khung search
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setMedQuery('cravit /617');
                        medSearchRef.current?.focus();
                      }}
                      className="mt-2 flex w-full max-w-[240px] items-center justify-between rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-left text-[11px] text-slate-600 transition hover:border-teal-400 hover:bg-teal-50/40"
                    >
                      <span className="font-mono">cravit /617</span>
                      <Search className="h-3.5 w-3.5 text-teal-600" />
                    </button>
                    <p className="mt-1.5 leading-relaxed text-slate-500">
                      Sẽ tự động điền &ldquo;Cravit 6 lần/ngày × 1 giọt/lần × 7 ngày&rdquo; chia đều
                      khung giờ 08:00 – 16:00.
                    </p>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 2: TOA MẪU */}
          {leftTab === 'templates' && (
            <div className="flex-1 space-y-2.5 p-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-700">
                  Danh sách toa mẫu ({templates.length})
                </span>
                <span className="text-[11px] text-slate-400">1-click áp dụng vào đơn mới</span>
              </div>

              {templates.length === 0 ? (
                <div className="rounded-lg border border-dashed border-slate-200 p-6 text-center text-xs text-slate-400">
                  Chưa có toa mẫu nào. Nhấn &ldquo;Tạo toa mẫu&rdquo; bên phải sau khi chọn thuốc.
                </div>
              ) : (
                <div className="space-y-2">
                  {templates.map((tpl) => (
                    <div
                      key={tpl.id}
                      className="rounded-lg border border-slate-200 bg-slate-50/50 p-2.5 text-xs transition hover:border-teal-300"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-bold text-slate-900">{tpl.name}</div>
                          {tpl.description && (
                            <div className="mt-0.5 text-[11px] text-slate-500">
                              {tpl.description}
                            </div>
                          )}
                        </div>
                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            disabled={applyingTemplateId === tpl.id}
                            onClick={() => void handleApplyTemplate(tpl)}
                            className="rounded-md bg-[#0D9488] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#0F766E] disabled:opacity-50"
                          >
                            {applyingTemplateId === tpl.id ? 'Đang tải...' : 'Áp dụng'}
                          </button>
                          {!tpl.id.startsWith('tpl-') && (
                            <button
                              type="button"
                              onClick={() => handleDeleteTemplate(tpl.id)}
                              className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                              title="Xóa toa mẫu"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                      <div className="mt-2 flex flex-wrap gap-1">
                        {tpl.items.map((it, idx) => (
                          <span
                            key={`${tpl.id}-${idx}`}
                            className="rounded bg-white px-2 py-0.5 text-[10px] font-medium text-slate-700 ring-1 ring-slate-200"
                          >
                            {it.medicineName} ({it.timesPerDay}l/n × {it.days}ng)
                          </span>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 3: LỊCH SỬ */}
          {leftTab === 'history' && (
            <div className="flex-1 space-y-2.5 p-3">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700">
                <History className="h-3.5 w-3.5 text-teal-600" />
                Lịch sử đơn thuốc của bệnh nhân
              </div>

              {loadingHistory ? (
                <div className="py-8 text-center text-xs text-slate-400">
                  Đang tải lịch sử kê đơn...
                </div>
              ) : (
                <div className="space-y-2">
                  {historyVisits
                    .filter((v) => (v.prescriptions || []).length > 0)
                    .map((v) =>
                      (v.prescriptions || []).map((rx) => (
                        <div
                          key={rx.id}
                          className="rounded-lg border border-slate-200 bg-slate-50/60 p-2.5 text-xs"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div>
                              <span className="font-mono font-bold text-teal-800">
                                {rx.nationalPrescriptionCode}
                              </span>
                              <span className="ml-2 text-[11px] text-slate-500">
                                {formatIsoToVi(rx.createdAt.slice(0, 10))}
                              </span>
                            </div>
                            <span className="rounded bg-white px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 ring-1 ring-slate-200">
                              {rx.status}
                            </span>
                          </div>
                          <ul className="mt-1.5 space-y-0.5 text-[11px] text-slate-700">
                            {rx.items.map((it, idx) => (
                              <li key={idx}>
                                • <strong>{it.medicineName}</strong> — {it.quantity} {it.unit}
                              </li>
                            ))}
                          </ul>
                        </div>
                      )),
                    )}

                  {historyVisits.every((v) => (v.prescriptions || []).length === 0) && (
                    <div className="rounded-lg border border-dashed border-slate-200 p-6 text-center text-xs text-slate-400">
                      Bệnh nhân chưa có đơn thuốc nào trước đây.
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* ----------------------------------------------------------------- */}
        {/* RIGHT COLUMN (xl:col-span-7): Đơn thuốc mới + Thuốc đang sử dụng  */}
        {/* ----------------------------------------------------------------- */}
        <div className="flex flex-col space-y-4 xl:col-span-7">
          {/* ĐƠN THUỐC MỚI */}
          <div className="space-y-2.5">
            {/* Section Header + Date Range */}
            <div className="flex items-center gap-3">
              <span className="shrink-0 text-xs font-bold text-[#0D9488]">Đơn thuốc mới</span>
              <div className="h-px flex-1 bg-slate-200" />
              {overallDateRange && (
                <span className="shrink-0 text-[11px] font-medium text-slate-500 tabular-nums">
                  {overallDateRange}
                </span>
              )}
            </div>

            {/* Sub-bar: Tổng N thuốc/vật tư + Xem chi tiết toggle */}
            <div className="flex flex-wrap items-center gap-4 text-xs">
              {effectiveDraftItems.length > 0 && (
                <span className="text-slate-600">
                  Tổng: <strong className="text-slate-900">{effectiveDraftItems.length}</strong> thuốc/vật tư
                </span>
              )}
              <button
                type="button"
                role="switch"
                aria-checked={showDetail}
                onClick={() => setShowDetail((prev) => !prev)}
                className="inline-flex items-center gap-2 text-xs font-medium text-slate-700"
              >
                <span
                  className={`relative inline-flex h-5 w-9 items-center rounded-full transition ${
                    showDetail ? 'bg-[#0D9488]' : 'bg-slate-300'
                  }`}
                >
                  <span
                    className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow-xs transition ${
                      showDetail ? 'translate-x-[18px]' : 'translate-x-1'
                    }`}
                  />
                </span>
                <span>Xem chi tiết</span>
              </button>
            </div>

            {/* Chú ý / Lời dặn của bác sĩ + Tạo toa mẫu card */}
            <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 shadow-2xs">
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setEditingAdvice((prev) => !prev)}
                  className="min-w-0 flex-1 text-left text-xs"
                >
                  {advice.trim() ? (
                    <span className="font-medium text-slate-800">
                      <span className="font-semibold text-[#0F5156]">Chú ý của bác sĩ: </span>
                      {advice}
                    </span>
                  ) : (
                    <span className="text-slate-400">
                      Chưa có chú ý của bác sĩ (nhấn để nhập lời dặn in trên toa thuốc)
                    </span>
                  )}
                </button>

                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingAdvice((prev) => !prev)}
                    title="Chỉnh sửa chú ý / lời dặn bác sĩ"
                    className="rounded p-1 text-slate-500 transition hover:bg-slate-100 hover:text-teal-700"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (effectiveDraftItems.length === 0) {
                        onNotify('err', 'Hãy thêm ít nhất 1 thuốc vào toa trước khi tạo toa mẫu');
                        return;
                      }
                      setCreatingTemplate((prev) => !prev);
                    }}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 transition hover:border-teal-400 hover:text-teal-700"
                  >
                    <Star className="h-3.5 w-3.5 fill-[#0D9488] text-[#0D9488]" />
                    Tạo toa mẫu
                  </button>
                </div>
              </div>

              {/* Inline Advice Editor */}
              {editingAdvice && (
                <div className="mt-2.5 space-y-2 border-t border-slate-100 pt-2.5">
                  <textarea
                    rows={2}
                    value={advice}
                    onChange={(e) => setAdvice(e.target.value)}
                    placeholder="Nhập lời dặn bác sĩ mắt (VD: Nhỏ cách nhau 5–10 phút giữa các lọ, không dụi mắt...)"
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs text-slate-800 outline-none focus:border-[#0D9488]"
                  />
                  <div className="flex flex-wrap gap-1">
                    {EYE_RX_ADVICE_CHIPS.map((chip) => (
                      <button
                        key={chip}
                        type="button"
                        onClick={() =>
                          setAdvice((prev) =>
                            prev.includes(chip)
                              ? prev
                              : prev.trim()
                                ? `${prev.trim()}; ${chip}`
                                : chip,
                          )
                        }
                        className="rounded-full border border-teal-200 bg-teal-50/70 px-2 py-0.5 text-[10px] font-medium text-teal-800 hover:bg-teal-100"
                      >
                        + {chip}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Inline Save Template Form */}
              {creatingTemplate && (
                <div className="mt-2.5 flex items-center gap-2 border-t border-slate-100 pt-2.5">
                  <input
                    value={newTemplateName}
                    onChange={(e) => setNewTemplateName(e.target.value)}
                    placeholder="Nhập tên toa mẫu (VD: Viêm kết mạc dị ứng trẻ em)..."
                    className="flex-1 rounded-md border border-slate-300 px-2.5 py-1 text-xs outline-none focus:border-[#0D9488]"
                  />
                  <button
                    type="button"
                    onClick={handleSaveCurrentAsTemplate}
                    className="rounded-md bg-[#0D9488] px-3 py-1 text-xs font-semibold text-white hover:bg-[#0F766E]"
                  >
                    Lưu mẫu
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCreatingTemplate(false);
                      setNewTemplateName('');
                    }}
                    className="rounded-md border border-slate-200 px-2 py-1 text-xs text-slate-500 hover:bg-slate-50"
                  >
                    Hủy
                  </button>
                </div>
              )}
            </div>

            {/* Draft Prescription List Card (Matches Image 1 empty / Image 2 populated) */}
            {draftItems.length === 0 ? (
              <div className="rounded-lg border border-slate-200 bg-white px-4 py-4 text-center text-xs font-medium text-teal-700/80 shadow-2xs">
                {activeEditor
                  ? `Đang chọn "${activeEditor.medicineName}" — nhấn "Thêm vào toa" để tiếp tục chọn thuốc khác, hoặc nhấn "Cho thuốc" để lưu ngay`
                  : 'Chưa có thuốc nào vừa được thêm'}
              </div>
            ) : (
              <div className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-2xs">
                <div className="flex items-center justify-between bg-[#EBF7FA] px-3.5 py-2 text-xs">
                  <span className="font-bold text-[#0F5156]">Đơn thuốc</span>
                  <span className="font-semibold text-slate-700">
                    {draftItems.length} thuốc/vật tư
                  </span>
                </div>

                <div className="divide-y divide-slate-100">
                  {draftItems.map((item) => {
                    const firstCourse = item.courses[0];
                    const shortRange = firstCourse
                      ? formatCourseDateRange(firstCourse.startDate, item.days, true)
                      : '';
                    const isEditingThis = editingDraftId === item.id;
                    return (
                      <div
                        key={item.id}
                        className={`relative px-3.5 py-3 transition ${
                          isEditingThis ? 'bg-teal-50/40' : 'hover:bg-slate-50/60'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-3">
                          {/* Left: Drug info + tags + time schedule */}
                          <div className="min-w-0 flex-1">
                            <button
                              type="button"
                              onClick={() => handleEditDraftItem(item)}
                              className="text-left text-xs font-bold text-slate-900 hover:text-[#0D9488]"
                            >
                              {item.medicineName}
                              {item.activeIngredient ? ` (${item.activeIngredient}` : ''}
                              {item.activeIngredient && item.concentration
                                ? ` ${item.concentration})`
                                : item.activeIngredient
                                  ? ')'
                                  : ''}
                            </button>

                            {/* Alert pills */}
                            <div className="mt-1 flex flex-wrap items-center gap-1">
                              {isHighAlertMedicine(item.drugType, item.activeIngredient) && (
                                <span className="inline-flex items-center gap-0.5 rounded bg-rose-50 px-1.5 py-0.5 text-[10px] font-bold text-rose-700 ring-1 ring-rose-200">
                                  <AlertCircle className="h-2.5 w-2.5" />
                                  High Alert:{' '}
                                  {item.drugType === 'ANTIBIOTIC'
                                    ? 'K'
                                    : item.drugType === 'NARCOTIC'
                                      ? 'N'
                                      : 'H'}
                                </span>
                              )}
                              {isLasaMedicine(item.drugType, item.unit, item.medicineName) && (
                                <span className="rounded bg-amber-300 px-1.5 py-0.5 text-[10px] font-extrabold text-amber-950">
                                  LASA
                                </span>
                              )}
                            </div>

                            {/* Boxed route tag */}
                            <div className="mt-1.5">
                              <span className="inline-block rounded border border-slate-300 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-700">
                                {item.routeLabel}
                              </span>
                            </div>

                            {/* Detailed schedule (when Xem chi tiết is ON) */}
                            {showDetail && (
                              <div className="mt-1.5 space-y-0.5 text-[11px] leading-relaxed text-[#0E7490]">
                                {item.courses.map((c, cIdx) => (
                                  <div key={c.id}>
                                    {item.courses.length > 1 && (
                                      <span className="mr-1 font-semibold text-slate-600">
                                        LT{cIdx + 1} ({c.days}ng):
                                      </span>
                                    )}
                                    {summarizeCourseSlots(c.slots, item.doseUnit)}
                                  </div>
                                ))}
                                {item.note && (
                                  <div className="italic text-slate-500">Ghi chú: {item.note}</div>
                                )}
                              </div>
                            )}
                          </div>

                          {/* Right: Date range + Days & Quantity + Menu + Dispense status */}
                          <div className="flex shrink-0 flex-col items-end justify-between self-stretch text-right">
                            <div className="flex items-start gap-2">
                              <div>
                                {shortRange && (
                                  <div className="text-[11px] text-slate-400 tabular-nums">
                                    {shortRange}
                                  </div>
                                )}
                                <div className="text-xs font-bold text-slate-800 tabular-nums">
                                  {item.days} ngày - {item.quantity} {item.unit}
                                </div>
                              </div>

                              <div className="relative">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setOpenMenuItemId((prev) =>
                                      prev === item.id ? null : item.id,
                                    );
                                  }}
                                  className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                                >
                                  <MoreHorizontal className="h-4 w-4" />
                                </button>
                                {openMenuItemId === item.id && (
                                  <div className="absolute right-0 z-20 mt-1 w-32 rounded-lg border border-slate-200 bg-white py-1 text-left text-xs shadow-lg">
                                    <button
                                      type="button"
                                      onClick={() => handleEditDraftItem(item)}
                                      className="flex w-full items-center gap-1.5 px-3 py-1.5 text-slate-700 hover:bg-teal-50 hover:text-teal-800"
                                    >
                                      <Pencil className="h-3 w-3" /> Chỉnh sửa
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleRemoveDraftItem(item.id)}
                                      className="flex w-full items-center gap-1.5 px-3 py-1.5 text-rose-600 hover:bg-rose-50"
                                    >
                                      <Trash2 className="h-3 w-3" /> Xóa thuốc
                                    </button>
                                  </div>
                                )}
                              </div>
                            </div>

                            <div className="mt-2 text-[11px] text-slate-400 tabular-nums">
                              Chưa phát: 0/{item.quantity}
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* THUỐC ĐANG SỬ DỤNG (Existing Prescriptions in Current Visit) */}
          <div className="space-y-2.5">
            <div className="flex items-center gap-3">
              <span className="shrink-0 text-xs font-bold text-[#0D9488]">
                Thuốc đang sử dụng ({activeUsingMedicineCount})
              </span>
              <div className="h-px flex-1 bg-slate-200" />
            </div>

            {existingPrescriptions.length === 0 ? (
              <div className="rounded-lg border border-slate-200 bg-white px-4 py-4 text-center text-xs text-slate-500 shadow-2xs">
                Không có thuốc đang sử dụng
              </div>
            ) : (
              <div className="space-y-2.5">
                {existingPrescriptions.map((rx) => (
                  <div
                    key={rx.id}
                    className="overflow-hidden rounded-lg border border-slate-200 bg-white text-xs shadow-2xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/70 px-3 py-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono text-xs font-bold text-teal-800">
                          {rx.nationalPrescriptionCode}
                        </span>
                        <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-bold uppercase">
                          Loại {rx.prescriptionType}
                        </span>
                        <span className="rounded bg-white px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 ring-1 ring-slate-200">
                          {rx.status}
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${SYNC_BADGE[rx.syncStatus]}`}
                        >
                          BYT: {rx.syncStatus}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setPrintRxId(rx.id)}
                          className="inline-flex items-center gap-1 rounded border border-teal-600 bg-white px-2 py-1 text-[11px] font-semibold text-teal-700 hover:bg-teal-50"
                        >
                          <Printer className="h-3 w-3" /> In đơn QR
                        </button>

                        {rx.status === 'ACTIVE' && rx.syncStatus === 'FAILED' && (
                          <button
                            type="button"
                            onClick={() => void handleRetrySync(rx.id)}
                            className="inline-flex items-center gap-1 rounded bg-amber-600 px-2 py-1 text-[11px] font-semibold text-white hover:bg-amber-700"
                          >
                            <RefreshCw className="h-3 w-3" /> Retry BYT
                          </button>
                        )}

                        {rx.status === 'ACTIVE' && !rx.isDispensed && (
                          <>
                            <button
                              type="button"
                              onClick={() => startRecreateFlow(rx)}
                              className="inline-flex items-center gap-1 rounded border border-amber-500 bg-amber-50 px-2 py-1 text-[11px] font-semibold text-amber-800 hover:bg-amber-100"
                            >
                              <RotateCcw className="h-3 w-3" /> Hủy &amp; Kê lại
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleCancelOnly(rx)}
                              className="inline-flex items-center gap-1 rounded border border-rose-300 bg-white px-2 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-50"
                            >
                              <XCircle className="h-3 w-3" /> Hủy đơn
                            </button>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="divide-y divide-slate-100 px-3 py-1">
                      {rx.items.map((item) => (
                        <div
                          key={item.id}
                          className="flex items-start justify-between gap-2 py-2"
                        >
                          <div className="min-w-0">
                            <div className="font-bold text-slate-800">{item.medicineName}</div>
                            <div className="mt-0.5 text-[11px] text-teal-700">
                              {item.usageInstruction}
                            </div>
                          </div>
                          <div className="shrink-0 text-right">
                            <div className="font-bold text-slate-800 tabular-nums">
                              {item.days ? `${item.days} ngày - ` : ''}
                              {item.quantity} {item.unit}
                            </div>
                            <div className="text-[10px] text-slate-400">
                              {rx.isDispensed ? 'Đã phát' : `Chưa phát: 0/${item.quantity}`}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>

                    {rx.cancelReason && (
                      <div className="border-t border-rose-100 bg-rose-50/50 px-3 py-1.5 text-[11px] text-rose-700">
                        Lý do hủy: {rx.cancelReason}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ===================================================================== */}
      {/* BOTTOM ACTION FOOTER BAR (In đơn sau khi lưu + Hẹn tái khám + Cho thuốc) */}
      {/* ===================================================================== */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-white px-4 py-2.5">
        {/* Left: Compact BYT Pre-Validation indicator */}
        <div className="min-w-0 flex-1 text-xs">
          {validationErrors.length > 0 ? (
            <div className="inline-flex items-center gap-1.5 text-rose-700">
              <AlertCircle className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate font-medium">{validationErrors[0]}</span>
            </div>
          ) : (
            <div className="inline-flex items-center gap-1.5 font-semibold text-emerald-700">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>Đạt chuẩn liên thông đơn thuốc quốc gia (donthuocquocgia.vn)</span>
            </div>
          )}
        </div>

        {/* Right: Print Toggle + Follow-up Days + Cho thuốc CTA */}
        <div className="flex flex-wrap items-center gap-4">
          {/* In đơn sau khi lưu toggle */}
          <button
            type="button"
            role="switch"
            aria-checked={printAfterSave}
            onClick={() => setPrintAfterSave((prev) => !prev)}
            className="inline-flex items-center gap-2 text-xs font-medium text-slate-700"
          >
            <span
              className={`relative inline-flex h-5 w-9 items-center rounded-full transition ${
                printAfterSave ? 'bg-[#0D9488]' : 'bg-slate-300'
              }`}
            >
              <span
                className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow-xs transition ${
                  printAfterSave ? 'translate-x-[18px]' : 'translate-x-1'
                }`}
              />
            </span>
            <span>In đơn sau khi lưu</span>
          </button>

          {/* Hẹn tái khám sau ... ngày */}
          <div className="rounded-lg border border-slate-200 bg-slate-50/70 px-2.5 py-1.5 text-xs">
            <label className="flex cursor-pointer items-center gap-1.5 font-medium text-slate-700">
              <input
                type="checkbox"
                checked={enableFollowUp}
                onChange={(e) => setEnableFollowUp(e.target.checked)}
                className="h-3.5 w-3.5 accent-[#0D9488]"
              />
              <span>Hẹn tái khám sau</span>
              {enableFollowUp && (
                <span className="text-[10px] font-semibold text-teal-700">
                  ({formatIsoToVi(addDaysIso(todayIsoDate(), followUpDays), true)})
                </span>
              )}
            </label>
            <div
              className={`mt-1 flex items-center justify-between rounded border border-slate-200 bg-white px-1.5 py-0.5 ${
                enableFollowUp ? '' : 'pointer-events-none opacity-50'
              }`}
            >
              <button
                type="button"
                onClick={() => setFollowUpDays((d) => Math.max(1, d - 1))}
                className="px-1 text-slate-500 hover:text-teal-700"
              >
                <Minus className="h-3 w-3" />
              </button>
              <input
                type="number"
                min={1}
                max={365}
                value={followUpDays}
                onChange={(e) => setFollowUpDays(Math.max(1, Number(e.target.value) || 1))}
                className="w-10 bg-transparent text-center text-xs font-bold text-slate-800 outline-none tabular-nums"
              />
              <span className="pr-1 text-[11px] text-slate-500">ngày</span>
              <button
                type="button"
                onClick={() => setFollowUpDays((d) => Math.min(365, d + 1))}
                className="px-1 text-slate-500 hover:text-teal-700"
              >
                <Plus className="h-3 w-3" />
              </button>
            </div>
          </div>

          {/* Primary Submit CTA */}
          <button
            type="button"
            disabled={submitting || validationErrors.length > 0}
            onClick={() => void handleSubmitPrescription()}
            className="rounded-lg bg-[#0D9488] px-6 py-2.5 text-sm font-bold text-white shadow-xs transition hover:bg-[#0F766E] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {submitting
              ? 'Đang lưu...'
              : recreateTarget
                ? `Hủy & Kê lại${effectiveDraftItems.length > 0 ? ` (${effectiveDraftItems.length})` : ''}`
                : `Cho thuốc${effectiveDraftItems.length > 0 ? ` (${effectiveDraftItems.length})` : ''}`}
          </button>
        </div>
      </div>

      {printRxId && (
        <PrescriptionPrintModal
          prescriptionId={printRxId}
          onClose={() => setPrintRxId(null)}
        />
      )}
    </div>
  );
}
