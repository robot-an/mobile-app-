"use client";

import React, { useState, useEffect, useRef } from "react";
import {
  Check,
  CheckCircle,
  Heart,
  AlertTriangle,
  Phone,
  User,
  Sparkles,
  Droplets,
  Plus,
  Trash2,
  Building,
  ShieldAlert,
  Link2,
  FileCheck2,
  Pill
} from "lucide-react";
import {
  MedicalRecord,
  MedicationItem,
  db,
  doc,
  setDoc,
  onSnapshot,
  collection,
  addDoc,
  auth,
  onAuthStateChanged,
  User as FirebaseUser
} from "@/lib/firebase";
import { backendFetch } from "@/lib/backend";
import { useRobotId } from "@/lib/robot-context";
import { guardedChanges, medicationSummary, stoppedText } from "@/lib/medication";
import { useGuardian } from "@/components/GuardianPin";
import SegTabs, { SegItem, SlidePane } from "@/components/SegTabs";
import { useHeaderAction } from "@/lib/header-action-context";
import ImportLabLinkModal, { ParsedLabImport } from "@/components/ImportLabLinkModal";

type TabId = "personal" | "medical" | "medications" | "contraindications" | "contact";

// Không có mục sinh hiệu: An không gắn cảm biến đo huyết áp, nhịp tim hay SpO2
const TABS: SegItem<TabId>[] = [
  { id: "personal", label: "Cá nhân", icon: User },
  { id: "medical", label: "Bệnh lý", icon: Heart },
  { id: "medications", label: "Thuốc", icon: Pill },
  { id: "contraindications", label: "Kiêng kỵ", icon: ShieldAlert },
  { id: "contact", label: "Liên hệ", icon: Phone }
];

export default function MobileMedicalRecordPage() {
  const robotId = useRobotId();
  const guardian = useGuardian();
  // Danh mục thuốc đang lưu thật, để biết lần lưu này có bỏ hay đổi thuốc nào không
  const savedMeds = useRef<MedicationItem[]>([]);

  const [activeTab, setActiveTab] = useState<TabId>("personal");
  const [saving, setSaving] = useState(false);
  const [success, setSuccess] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [user, setUser] = useState<FirebaseUser | null>(null);
  const [showImportModal, setShowImportModal] = useState(false);
  const [pendingLabImport, setPendingLabImport] = useState<ParsedLabImport | null>(null);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => setUser(u));
    return () => unsub();
  }, []);

  const [formData, setFormData] = useState<MedicalRecord>({
    robot_id: robotId,
    patient_id: "patient_01",
    medical_code: "",
    insurance_code: "",
    target_type: "elderly",
    full_name: "",
    age: 0,
    gender: "male",
    blood_type: "A+",
    medical_history: "",
    chronic_conditions: [],
    allergies: "",
    medication_schedule: "",
    medications_list: [],
    contraindications: [],
    primary_doctor: {
      name: "",
      hospital: "",
      phone: "",
      specialty: ""
    },
    emergency_contact: "",
    notes: ""
  });

  const [chronicInput, setChronicInput] = useState("");
  const [contraInput, setContraInput] = useState("");

  useEffect(() => {
    try {
      const unsub = onSnapshot(doc(db, "medical_records", robotId), (docSnap) => {
        if (docSnap.exists()) {
          const data = docSnap.data() as MedicalRecord;
          savedMeds.current = data.medications_list || [];
          setFormData((prev) => ({ ...prev, ...data }));
        }
      });
      return () => unsub();
    } catch (err) {
      console.warn("Firestore onSnapshot error:", err);
    }
  }, [robotId]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: name === "age" ? parseInt(value) || 0 : value
    }));
  };

  const handleDoctorChange = (field: string, value: string) => {
    setFormData((prev) => ({
      ...prev,
      primary_doctor: {
        name: prev.primary_doctor?.name || "",
        hospital: prev.primary_doctor?.hospital || "",
        phone: prev.primary_doctor?.phone || "",
        specialty: prev.primary_doctor?.specialty || "",
        ...prev.primary_doctor,
        [field]: value
      }
    }));
  };

  const addChronicCondition = () => {
    if (!chronicInput.trim()) return;
    setFormData((prev) => ({
      ...prev,
      chronic_conditions: [...(prev.chronic_conditions || []), chronicInput.trim()]
    }));
    setChronicInput("");
  };

  const removeChronicCondition = (index: number) => {
    setFormData((prev) => ({
      ...prev,
      chronic_conditions: prev.chronic_conditions?.filter((_, i) => i !== index)
    }));
  };

  const addContraindication = () => {
    if (!contraInput.trim()) return;
    setFormData((prev) => ({
      ...prev,
      contraindications: [...(prev.contraindications || []), contraInput.trim()]
    }));
    setContraInput("");
  };

  const removeContraindication = (index: number) => {
    setFormData((prev) => ({
      ...prev,
      contraindications: prev.contraindications?.filter((_, i) => i !== index)
    }));
  };

  const handleMedChange = (index: number, field: keyof MedicationItem, value: any) => {
    setFormData((prev) => {
      const list = [...(prev.medications_list || [])];
      list[index] = { ...list[index], [field]: value };
      return { ...prev, medications_list: list };
    });
  };

  const addMedication = () => {
    const newMed: MedicationItem = {
      id: `med_${Date.now()}`,
      name: "Thuốc mới",
      dosage: "1 viên",
      times: ["08:00"],
      instructions: "Uống sau ăn với nước ấm",
      purpose: "Điều trị bệnh",
      remaining_pills: 30,
      doctor_prescribed: formData.primary_doctor?.name || "Bác sĩ điều trị"
    };
    setFormData((prev) => ({
      ...prev,
      medications_list: [...(prev.medications_list || []), newMed]
    }));
  };

  const removeMedication = (index: number) => {
    setFormData((prev) => ({
      ...prev,
      medications_list: prev.medications_list?.filter((_, i) => i !== index)
    }));
  };

  const handleImported = (parsed: ParsedLabImport) => {
    const currentYear = new Date().getFullYear();

    setFormData((prev) => ({
      ...prev,
      full_name: parsed.full_name || prev.full_name,
      gender: parsed.gender || prev.gender,
      age: parsed.birth_year ? currentYear - parsed.birth_year : prev.age,
      phone: parsed.phone || prev.phone,
      diagnosis: parsed.diagnosis || prev.diagnosis,
      health_classification: parsed.health_classification || prev.health_classification,
      notes: parsed.recommendations || prev.notes,
      primary_doctor: {
        name: parsed.ordering_doctor || prev.primary_doctor?.name || "",
        hospital: parsed.facility || prev.primary_doctor?.hospital || "",
        phone: prev.primary_doctor?.phone || "",
        specialty: prev.primary_doctor?.specialty || ""
      }
    }));

    setPendingLabImport(parsed);
    setShowImportModal(false);
    setActiveTab("personal");
  };

  const saveRecord = async () => {
    const meds = formData.medications_list || [];
    const changes = guardedChanges(savedMeds.current, meds);
    if (changes.length) {
      const ok = await guardian.ask({
        title: "Lưu thay đổi về thuốc?",
        lines: changes,
        mustAgree: "Thay đổi này đúng theo lời dặn của bác sĩ.",
        confirmLabel: "Lưu thay đổi"
      });
      if (!ok) return;
    }

    setSaving(true);
    setSuccess(false);
    setSaveError(null);

    try {
      const payload: MedicalRecord = {
        ...formData,
        // Dòng thuốc An đọc khi trò chuyện phải đi theo danh mục thuốc
        ...(meds.length || savedMeds.current.length ? { medication_schedule: medicationSummary(meds) } : {}),
        updated_at: new Date().toISOString()
      };

      await setDoc(doc(db, "medical_records", robotId), payload, { merge: true });

      if (pendingLabImport) {
        const importPayload = {
          source: "medlatec",
          test_code: pendingLabImport.test_code || null,
          test_date: pendingLabImport.test_date || null,
          facility: pendingLabImport.facility || null,
          ordering_doctor: pendingLabImport.ordering_doctor || null,
          status: pendingLabImport.status || null,
          diagnosis: pendingLabImport.diagnosis || null,
          health_classification: pendingLabImport.health_classification || null,
          recommendations: pendingLabImport.recommendations || null,
          results: pendingLabImport.results || [],
          imported_at: new Date().toISOString(),
          imported_by: user?.uid || "unknown"
        };
        await addDoc(collection(db, "medical_records", robotId, "lab_imports"), importPayload).catch((err) =>
          console.warn("Lưu lịch sử phiếu xét nghiệm thất bại:", err)
        );
        setPendingLabImport(null);
      }

      await backendFetch(`/api/medical-records?robot_id=${robotId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      }).catch((err) => console.warn("Backend sync note:", err));

      setSuccess(true);
      setTimeout(() => setSuccess(false), 4000);
    } catch (err: any) {
      // Khong duoc gia vo thanh cong khi Firestore tu choi ghi (VD: permission-denied) -
      // truoc day o day gia lap setSuccess(true) khien loi quyen bi che mat hoan toan.
      console.error("Lỗi lưu sổ y bạ:", err);
      setSaveError(err?.code === "permission-denied"
        ? "Không có quyền ghi Firestore (permission-denied) - dữ liệu CHƯA được lưu lên Cloud."
        : `Lưu thất bại: ${err?.message || "Lỗi không xác định"}`);
    } finally {
      setSaving(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    saveRecord();
  };

  // Dang ky nut Luu dang icon tick tren navbar chung, thay vi nut day o cuoi form
  useHeaderAction(Check, saveRecord, { loading: saving, label: "Lưu Sổ Y Bạ" });

  return (
    <div className="an-page select-none">
      {success && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl flex items-center space-x-2.5 text-xs font-bold animate-fadeIn flex-shrink-0 shadow-xs">
          <CheckCircle className="w-4 h-4 text-emerald-600 flex-shrink-0" />
          <span>Đã lưu sổ y bạ.</span>
        </div>
      )}

      {saveError && (
        <div className="p-3 bg-red-50 border border-red-200 text-red-800 rounded-xl flex items-center space-x-2.5 text-xs font-bold animate-fadeIn flex-shrink-0 shadow-xs">
          <AlertTriangle className="w-4 h-4 text-red-600 flex-shrink-0" />
          <span>{saveError}</span>
        </div>
      )}

      {pendingLabImport ? (
        <div className="p-3 bg-blue-50/70 border border-blue-100 rounded-xl flex items-center gap-2.5 flex-shrink-0">
          <FileCheck2 className="w-4 h-4 text-medical-blue flex-shrink-0" />
          <p className="text-2xs font-semibold text-slate-700 flex-1">
            Đã đọc phiếu xét nghiệm. Kiểm tra lại rồi bấm Lưu ở góc trên. Kết quả gốc ({pendingLabImport.results?.length || 0} dòng) được cất kèm sổ y bạ.
          </p>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setShowImportModal(true)}
          className="flex-shrink-0 inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-blue-50 hover:bg-blue-100 border border-blue-100 text-medical-blue font-bold text-xs transition-colors self-start"
        >
          <Link2 className="w-3.5 h-3.5" />
          <span>Nhập từ phiếu xét nghiệm (dán link)</span>
        </button>
      )}

      <SegTabs label="Các mục trong sổ y bạ" items={TABS} value={activeTab} onChange={setActiveTab} />

      {/* Form */}
      <SlidePane index={TABS.findIndex((t) => t.id === activeTab)}>
      <form onSubmit={handleSubmit} className="an-card space-y-4">
        
        {/* TAB 1: CA NHAN - chi thong tin dinh danh, khong lien quan benh ly */}
        {activeTab === "personal" && (
          <div className="space-y-3.5 flex-1">
            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className="block text-2xs font-bold text-slate-600 mb-1">
                  Đối tượng
                </label>
                <select
                  name="target_type"
                  value={formData.target_type}
                  onChange={handleChange}
                  className="w-full px-2.5 py-2 rounded-xl border border-slate-200 bg-slate-50 font-bold text-slate-900 text-xs focus:border-medical-blue focus:ring-0"
                >
                  <option value="elderly">Ông bà</option>
                  <option value="child">Trẻ em</option>
                </select>
              </div>

              <div>
                <label className="block text-2xs font-bold text-slate-600 mb-1">
                  Giới tính
                </label>
                <select
                  name="gender"
                  value={formData.gender || "male"}
                  onChange={handleChange}
                  className="w-full px-2.5 py-2 rounded-xl border border-slate-200 bg-slate-50 font-bold text-slate-900 text-xs focus:border-medical-blue focus:ring-0"
                >
                  <option value="male">Nam</option>
                  <option value="female">Nữ</option>
                  <option value="other">Khác</option>
                </select>
              </div>

              <div>
                <label className="block text-2xs font-bold text-slate-600 mb-1 flex items-center gap-0.5">
                  <Droplets className="w-3 h-3 text-red-500" />
                  <span>Nhóm máu</span>
                </label>
                <select
                  name="blood_type"
                  value={formData.blood_type || "A+"}
                  onChange={handleChange}
                  className="w-full px-2.5 py-2 rounded-xl border border-slate-200 bg-slate-50 font-bold text-slate-900 text-xs focus:border-medical-blue focus:ring-0"
                >
                  <option value="A+">A+</option>
                  <option value="O+">O+</option>
                  <option value="B+">B+</option>
                  <option value="AB+">AB+</option>
                  <option value="A-">A-</option>
                  <option value="O-">O-</option>
                  <option value="B-">B-</option>
                  <option value="AB-">AB-</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-12 gap-2.5">
              <div className="col-span-9">
                <label className="block text-2xs font-bold text-slate-600 mb-1 flex items-center gap-1">
                  <User className="w-3 h-3 text-medical-blue" />
                  <span>Họ và tên</span>
                </label>
                <input
                  type="text"
                  name="full_name"
                  value={formData.full_name}
                  onChange={handleChange}
                  placeholder="VD: Nguyễn Văn A"
                  required
                  className="w-full px-2.5 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-900 bg-slate-50 focus:border-medical-blue focus:ring-0"
                />
              </div>

              <div className="col-span-3">
                <label className="block text-2xs font-bold text-slate-600 mb-1 text-center">
                  Tuổi
                </label>
                <input
                  type="number"
                  name="age"
                  value={formData.age}
                  onChange={handleChange}
                  min={1}
                  max={120}
                  required
                  className="w-full px-1.5 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-900 bg-slate-50 focus:border-medical-blue focus:ring-0 text-center"
                />
              </div>
            </div>

            <div className="p-2.5 bg-slate-50 rounded-xl space-y-2.5">
              <label className="block text-2xs font-bold text-slate-600">
                Mã hồ sơ
              </label>
              <div className="grid gap-2">
                <div>
                  <label className="block text-2xs font-bold text-slate-500 mb-0.5">Mã BN nội bộ</label>
                  <input
                    type="text"
                    name="patient_id"
                    value={formData.patient_id || ""}
                    onChange={handleChange}
                    placeholder="patient_01"
                    className="w-full px-2 py-1.5 rounded-lg border border-slate-300 text-xs font-bold text-slate-700 bg-white focus:border-medical-blue focus:ring-0"
                  />
                </div>
                <div>
                  <label className="block text-2xs font-bold text-slate-500 mb-0.5">Mã hồ sơ XN</label>
                  <input
                    type="text"
                    name="medical_code"
                    value={formData.medical_code || ""}
                    onChange={handleChange}
                    placeholder="220826-560007302212"
                    className="w-full px-2 py-1.5 rounded-lg border border-slate-300 text-xs font-bold text-slate-700 bg-white focus:border-medical-blue focus:ring-0"
                  />
                </div>
                <div>
                  <label className="block text-2xs font-bold text-slate-500 mb-0.5">Số thẻ BHYT</label>
                  <input
                    type="text"
                    name="insurance_code"
                    value={formData.insurance_code || ""}
                    onChange={handleChange}
                    placeholder="DN4010123456789"
                    className="w-full px-2 py-1.5 rounded-lg border border-slate-300 text-xs font-bold text-slate-700 bg-white focus:border-medical-blue focus:ring-0"
                  />
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: BENH LY - tien su, benh man tinh, di ung - tach rieng khoi ca nhan */}
        {activeTab === "medical" && (
          <div className="space-y-3.5 flex-1">
            <div>
              <label className="block text-2xs font-bold text-slate-600 mb-1 flex items-center gap-1">
                <Heart className="w-3 h-3 text-red-500" />
                <span>Bệnh nền và phẫu thuật</span>
              </label>
              <textarea
                name="medical_history"
                rows={3}
                value={formData.medical_history}
                onChange={handleChange}
                placeholder="VD: Rối loạn lipid máu, Block nhánh phải, Thoái hóa cột sống cổ, Viêm loét dạ dày..."
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-medium text-slate-900 bg-slate-50 focus:border-medical-blue focus:ring-0 leading-relaxed"
              />
            </div>

            <div className="p-2.5 bg-slate-50 rounded-xl space-y-2">
              <label className="block text-2xs font-bold text-slate-600 flex items-center justify-between">
                <span>Bệnh mãn tính (ICD-10)</span>
                <span className="text-2xs text-medical-blue font-bold lowercase">({formData.chronic_conditions?.length || 0} bệnh)</span>
              </label>

              <div className="flex flex-wrap gap-1.5">
                {formData.chronic_conditions?.map((item, idx) => (
                  <div key={idx} className="flex items-center space-x-1 px-2 py-1 bg-white rounded-lg text-2xs font-bold text-slate-800 shadow-2xs">
                    <span>• {item}</span>
                    <button
                      type="button"
                      onClick={() => removeChronicCondition(idx)}
                      className="text-slate-400 hover:text-red-500 p-0.5"
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>

              <div className="flex items-center gap-1.5 pt-1">
                <input
                  type="text"
                  value={chronicInput}
                  onChange={(e) => setChronicInput(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), addChronicCondition())}
                  placeholder="Nhập thêm bệnh mãn tính / mã ICD-10..."
                  className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-medium bg-white focus:border-medical-blue focus:ring-0"
                />
                <button
                  type="button"
                  onClick={addChronicCondition}
                  className="px-3 py-1.5 bg-slate-800 hover:bg-slate-900 text-white rounded-lg text-xs font-bold flex items-center gap-1"
                >
                  <Plus className="w-3 h-3" /> Thêm
                </button>
              </div>
            </div>

            <div>
              <label className="block text-2xs font-bold text-slate-600 mb-1 flex items-center gap-1">
                <ShieldAlert className="w-3 h-3 text-amber-500" />
                <span>Dị ứng thức ăn và thuốc</span>
              </label>
              <input
                type="text"
                name="allergies"
                value={formData.allergies}
                onChange={handleChange}
                placeholder="VD: Dị ứng hành lá, dị ứng Penicillin..."
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-900 bg-slate-50 focus:border-medical-blue focus:ring-0"
              />
            </div>
          </div>
        )}

        {/* TAB 4: DANH MỤC THUỐC */}
        {activeTab === "medications" && (
          <div className="space-y-3 flex-1">
            <div className="flex items-center justify-between pb-1.5 border-b border-slate-100">
              <span className="text-xs font-bold text-slate-900">
                Thuốc ({formData.medications_list?.length || 0})
              </span>
              <button
                type="button"
                onClick={addMedication}
                className="px-2.5 py-1 bg-medical-blue text-white rounded-lg text-2xs font-bold flex items-center gap-1 shadow-xs hover:bg-medical-hover"
              >
                <Plus className="w-3 h-3" /> Thêm thuốc
              </button>
            </div>

            <div className="space-y-2.5 ">
              {formData.medications_list?.map((med, index) => (
                <div key={med.id || index} className="p-3 bg-slate-50 rounded-xl space-y-2 relative">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex-1 flex items-center gap-1.5">
                      <span className="text-2xs font-bold text-slate-400">#{index + 1}</span>
                      <input
                        type="text"
                        value={med.name}
                        onChange={(e) => handleMedChange(index, "name", e.target.value)}
                        placeholder="Tên thuốc..."
                        className="w-full px-2 py-1 rounded-lg border border-slate-300 font-bold text-xs text-slate-900 bg-white"
                      />
                    </div>
                    
                    <div className="w-24">
                      <input
                        type="text"
                        value={med.dosage}
                        onChange={(e) => handleMedChange(index, "dosage", e.target.value)}
                        placeholder="Liều (20mg)"
                        className="w-full px-2 py-1 rounded-lg border border-slate-300 font-bold text-xs text-slate-800 bg-white text-center"
                      />
                    </div>

                    <button
                      type="button"
                      onClick={() => removeMedication(index)}
                      className="p-1 text-slate-400 hover:text-red-500 rounded-md"
                      title="Xóa thuốc"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {med.stopped_at && (
                    <p className="text-sm font-bold text-emerald-800 bg-emerald-50 rounded-lg px-2.5 py-1.5">
                      {stoppedText(med.stopped_at)}, An không nhắc nữa. Muốn uống lại thì vào trang Lịch.
                    </p>
                  )}

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-2xs font-bold text-slate-500 mb-0.5">Khung giờ nhắc uống</label>
                      <input
                        type="text"
                        value={med.times?.join(", ") || "20:00"}
                        onChange={(e) => handleMedChange(index, "times", e.target.value.split(",").map(t => t.trim()))}
                        placeholder="20:00, 08:00"
                        className="w-full px-2 py-1 rounded-lg border border-slate-300 text-xs font-bold text-medical-blue bg-white"
                      />
                    </div>

                    <div>
                      <label className="block text-2xs font-bold text-slate-500 mb-0.5">Mục đích / Công dụng</label>
                      <input
                        type="text"
                        value={med.purpose}
                        onChange={(e) => handleMedChange(index, "purpose", e.target.value)}
                        placeholder="Hạ mỡ máu, giảm LDL..."
                        className="w-full px-2 py-1 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 bg-white"
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor={`med-look-${med.id}`} className="block text-2xs font-bold text-slate-500 mb-0.5">Hình dáng, màu thuốc (An tả lại để khỏi lấy nhầm)</label>
                    <input
                      id={`med-look-${med.id}`}
                      type="text"
                      maxLength={60}
                      value={med.appearance || ""}
                      onChange={(e) => handleMedChange(index, "appearance", e.target.value)}
                      placeholder="Viên tròn, màu hồng"
                      className="w-full px-2 py-1 rounded-lg border border-slate-300 text-xs font-medium text-slate-800 bg-white"
                    />
                  </div>

                  <div>
                    <label className="block text-2xs font-bold text-slate-500 mb-0.5">Cách dùng & Lưu ý</label>
                    <input
                      type="text"
                      value={med.instructions}
                      onChange={(e) => handleMedChange(index, "instructions", e.target.value)}
                      placeholder="Uống sau ăn no với nước lọc..."
                      className="w-full px-2 py-1 rounded-lg border border-slate-300 text-xs font-medium text-slate-800 bg-white"
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 5: CHỐNG CHỈ ĐỊNH */}
        {activeTab === "contraindications" && (
          <div className="space-y-3 flex-1">
            <div className="p-2.5 bg-red-50 border border-red-200 rounded-xl flex items-center space-x-2 text-xs text-red-900 font-bold">
              <AlertTriangle className="w-4 h-4 text-red-600 flex-shrink-0" />
              <span>Robot sẽ cảnh báo ngay nếu người bệnh vi phạm các điều cấm kỵ này.</span>
            </div>

            <div className="space-y-2 ">
              {formData.contraindications?.map((item, idx) => (
                <div key={idx} className="p-2.5 rounded-lg bg-red-50 flex items-start justify-between space-x-2 text-xs text-slate-800 font-medium leading-relaxed">
                  <div className="flex items-start space-x-2 min-w-0">
                    <span className="text-red-500 font-black text-sm leading-none">•</span>
                    <span>{item}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeContraindication(idx)}
                    className="text-slate-400 hover:text-red-500 p-0.5 flex-shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>

            <div className="flex items-center gap-1.5 pt-2 border-t border-slate-100">
              <input
                type="text"
                value={contraInput}
                onChange={(e) => setContraInput(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), addContraindication())}
                placeholder="Nhập thêm chống chỉ định / thực phẩm kiêng khem..."
                className="flex-1 px-3 py-2 rounded-xl border border-slate-300 text-xs font-medium bg-white focus:border-red-500 focus:ring-0"
              />
              <button
                type="button"
                onClick={addContraindication}
                className="px-3.5 py-2 bg-red-600 hover:bg-red-700 text-white rounded-xl text-xs font-bold flex items-center gap-1 shadow-xs"
              >
                <Plus className="w-3.5 h-3.5" /> Thêm
              </button>
            </div>
          </div>
        )}

        {/* TAB 6: LIÊN HỆ - bac si, benh vien, nguoi than khan cap, dan do AI */}
        {activeTab === "contact" && (
          <div className="space-y-3.5 flex-1">
            <div className="p-2.5 bg-slate-50 rounded-xl space-y-2.5">
              <label className="block text-2xs font-bold text-slate-600">
                Bác sĩ điều trị
              </label>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-2xs font-bold text-slate-500 mb-0.5">Tên bác sĩ</label>
                  <input
                    type="text"
                    value={formData.primary_doctor?.name || ""}
                    onChange={(e) => handleDoctorChange("name", e.target.value)}
                    placeholder="Bác sĩ PKĐK MEDLATEC"
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-medium text-slate-900 bg-white focus:border-medical-blue focus:ring-0"
                  />
                </div>
                <div>
                  <label className="block text-2xs font-bold text-slate-500 mb-0.5">Chuyên khoa</label>
                  <input
                    type="text"
                    value={formData.primary_doctor?.specialty || ""}
                    onChange={(e) => handleDoctorChange("specialty", e.target.value)}
                    placeholder="Nội tổng quát & Tim mạch"
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-medium text-slate-900 bg-white focus:border-medical-blue focus:ring-0"
                  />
                </div>
                <div>
                  <label className="block text-2xs font-bold text-slate-500 mb-0.5 flex items-center gap-1">
                    <Building className="w-3 h-3 text-indigo-500" /> Đơn vị khám / Bệnh viện
                  </label>
                  <input
                    type="text"
                    value={formData.primary_doctor?.hospital || ""}
                    onChange={(e) => handleDoctorChange("hospital", e.target.value)}
                    placeholder="PKĐK MEDLATEC Tây Hồ"
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-medium text-slate-900 bg-white focus:border-medical-blue focus:ring-0"
                  />
                </div>
                <div>
                  <label className="block text-2xs font-bold text-slate-500 mb-0.5">SĐT phòng khám</label>
                  <input
                    type="text"
                    value={formData.primary_doctor?.phone || ""}
                    onChange={(e) => handleDoctorChange("phone", e.target.value)}
                    placeholder="1900565656"
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-bold text-slate-700 bg-white focus:border-medical-blue focus:ring-0"
                  />
                </div>
              </div>
            </div>

            <div>
              <label className="block text-2xs font-bold text-slate-600 mb-1 flex items-center gap-1">
                <Phone className="w-3 h-3 text-emerald-600" />
                <span>Người nhận báo khẩn cấp</span>
              </label>
              <input
                type="text"
                name="emergency_contact"
                value={formData.emergency_contact}
                onChange={handleChange}
                placeholder="0846.888.196 (Người thân khẩn cấp)"
                required
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-900 bg-slate-50 focus:border-medical-blue focus:ring-0"
              />
            </div>

            <div>
              <label className="block text-2xs font-bold text-slate-600 mb-1 flex items-center gap-1">
                <Sparkles className="w-3 h-3 text-indigo-500" />
                <span>Dặn thêm An</span>
              </label>
              <textarea
                name="notes"
                rows={3}
                value={formData.notes || ""}
                onChange={handleChange}
                placeholder="VD: Nhắc anh Hiệp kiêng ăn hành lá, hạn chế dầu mỡ và tập duỗi cổ định kỳ..."
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-medium text-slate-900 bg-slate-50 focus:border-medical-blue focus:ring-0 leading-relaxed"
              />
            </div>
          </div>
        )}

      </form>
      </SlidePane>

      {showImportModal && (
        <ImportLabLinkModal onClose={() => setShowImportModal(false)} onImported={handleImported} />
      )}
    </div>
  );
}
