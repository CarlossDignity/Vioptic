/* Created by Vioniqa */
import { useCallback, useEffect, useRef, useState } from "react";
import { Calendar, Eye, MapPin, Phone, Plus, ReceiptText, UserRound } from "lucide-react";

import { api } from "../services/api";
import type { Patient, PatientDetail, PrescriptionData } from "../types/erp";
import {
  V3Alert,
  V3Badge,
  V3Button,
  V3Card,
  V3CardHeader,
  V3Empty,
  V3FormField,
  V3Input,
  V3Modal,
  V3Search,
  v3Vars,
  type V3Skin,
} from "../v3/V3Primitives";

function fmtTL(val: string | number) {
  return (
    "₺" +
    Number(val || 0).toLocaleString("tr-TR", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })
  );
}

function fmtDate(iso: string | null) {
  if (!iso) return "—";
  try {
    return new Intl.DateTimeFormat("tr-TR", { dateStyle: "medium" }).format(new Date(iso));
  } catch {
    return iso;
  }
}

const EMPTY_RX: PrescriptionData = {
  right_far: { sph: "", cyl: "", ax: "" },
  right_near: { sph: "", cyl: "", ax: "" },
  left_far: { sph: "", cyl: "", ax: "" },
  left_near: { sph: "", cyl: "", ax: "" },
};

export function PatientsPage({
  skin = "apple",
  token,
  canEdit = true,
}: {
  skin?: V3Skin;
  token: string;
  canEdit?: boolean;
}) {
  const t = v3Vars(skin);
  const [patients, setPatients] = useState<Patient[]>([]);
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [detail, setDetail] = useState<PatientDetail | null>(null);
  const [msg, setMsg] = useState<{ status: "success" | "danger"; text: string } | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [saving, setSaving] = useState(false);
  const loadSeqRef = useRef(0);

  const load = useCallback(
    async (queryOverride?: string) => {
      const seq = ++loadSeqRef.current;
      const q = (queryOverride !== undefined ? queryOverride : search).trim() || undefined;
      try {
        const list = await api.listPatients(token, q);
        if (seq !== loadSeqRef.current) return;
        setPatients(list);
        setSelectedId((prev) => {
          if (prev && list.some((p) => p.id === prev)) return prev;
          return list[0]?.id ?? null;
        });
      } catch (err) {
        if (seq !== loadSeqRef.current) return;
        setMsg({
          status: "danger",
          text: err instanceof Error ? err.message : "Hasta listesi yüklenemedi.",
        });
      }
    },
    [token, search]
  );

  useEffect(() => {
    const delay = search.trim() ? 250 : 0;
    const timer = window.setTimeout(() => {
      void load(search);
    }, delay);
    return () => window.clearTimeout(timer);
  }, [token, search, load]);

  useEffect(() => {
    if (!selectedId) {
      setDetail(null);
      return;
    }
    let cancelled = false;
    api
      .getPatient(token, selectedId)
      .then((d) => {
        if (!cancelled) setDetail(d);
      })
      .catch(() => {
        if (!cancelled) setDetail(null);
      });
    return () => {
      cancelled = true;
    };
  }, [token, selectedId]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMsg(null);
    try {
      const created = await api.createPatient(token, {
        first_name: firstName,
        last_name: lastName,
        phone: phone || undefined,
        address: address || undefined,
        has_glasses_rx: false,
        has_lens_rx: false,
        prescription_data: EMPTY_RX,
      });
      setMsg({ status: "success", text: `${created.full_name} kaydedildi.` });
      setFirstName("");
      setLastName("");
      setPhone("");
      setAddress("");
      setCreateOpen(false);
      await load();
      setSelectedId(created.id);
    } catch (err) {
      setMsg({ status: "danger", text: err instanceof Error ? err.message : "Hasta eklenemedi." });
    } finally {
      setSaving(false);
    }
  };

  const rx = detail?.prescription_data || EMPTY_RX;

  return (
    <div className="space-y-5">
      {msg && (
        <V3Alert skin={skin} status={msg.status} message={msg.text} onDismiss={() => setMsg(null)} />
      )}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Left Master Patient List */}
        <V3Card skin={skin} className="overflow-hidden xl:col-span-5">
          <V3CardHeader
            skin={skin}
            icon={<UserRound className="h-4 w-4" />}
            title="Hasta Takibi"
            badge={<V3Badge skin={skin} tone="primary" mono>{patients.length}</V3Badge>}
            action={
              canEdit ? (
                <V3Button skin={skin} variant="primary" size="sm" onClick={() => setCreateOpen(true)}>
                  <Plus className="h-4 w-4" /> Yeni Hasta
                </V3Button>
              ) : undefined
            }
          />
          <div className={`border-b ${t.border} p-4`}>
            <V3Search
              skin={skin}
              value={search}
              onChange={setSearch}
              placeholder="Ad, soyad, telefon veya adres..."
            />
          </div>

          <div className={`max-h-[560px] divide-y ${t.border} overflow-y-auto`}>
            {patients.length === 0 ? (
              <V3Empty skin={skin} icon={<UserRound className="h-5 w-5" />} title="Hasta kaydı yok" />
            ) : (
              patients.map((pt) => {
                const active = pt.id === selectedId;
                return (
                  <button
                    key={pt.id}
                    type="button"
                    onClick={() => setSelectedId(pt.id)}
                    className={`flex w-full cursor-pointer items-center justify-between gap-3 px-5 py-3.5 text-left transition ${
                      active ? t.accentSoft : t.hover
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className={`truncate text-[14px] font-semibold ${t.text}`}>
                          {pt.full_name}
                        </span>
                      </div>
                      <div className={`mt-1 flex items-center gap-3 font-mono text-[11.5px] ${t.muted}`}>
                        <span>{pt.phone || "—"}</span>
                        {pt.address && <span className="truncate font-sans">{pt.address}</span>}
                      </div>
                    </div>
                    <div className="shrink-0 text-right">
                      <div className={`font-mono text-[13.5px] font-semibold tabular-nums ${t.text}`}>
                        {fmtTL(pt.total_spent)}
                      </div>
                      <div className={`text-[11px] ${t.faint}`}>{pt.sales_count} işlem</div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </V3Card>

        {/* Right Patient Detail & Rx History */}
        <V3Card skin={skin} className="overflow-hidden xl:col-span-7">
          {detail ? (
            <>
              <V3CardHeader
                skin={skin}
                icon={<UserRound className="h-4 w-4" />}
                title={detail.full_name}
              />

              <div className="space-y-6 p-6">
                {/* Contact & Totals */}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className={`border ${t.border} ${t.subtle} ${t.subRadius} p-3.5`}>
                    <div className={`flex items-center gap-1.5 text-[11.5px] ${t.faint}`}>
                      <Phone className="h-3.5 w-3.5" /> Telefon
                    </div>
                    <div className={`mt-1 font-mono text-[13.5px] font-semibold ${t.text}`}>
                      {detail.phone || "—"}
                    </div>
                  </div>
                  <div className={`border ${t.border} ${t.subtle} ${t.subRadius} p-3.5`}>
                    <div className={`flex items-center gap-1.5 text-[11.5px] ${t.faint}`}>
                      <MapPin className="h-3.5 w-3.5" /> Adres
                    </div>
                    <div className={`mt-1 truncate text-[13.5px] font-semibold ${t.text}`}>
                      {detail.address || "—"}
                    </div>
                  </div>
                  <div className={`border ${t.border} ${t.subtle} ${t.subRadius} p-3.5`}>
                    <div className={`flex items-center gap-1.5 text-[11.5px] ${t.faint}`}>
                      <Calendar className="h-3.5 w-3.5" /> Toplam Alışveriş
                    </div>
                    <div className={`mt-1 font-mono text-[14px] font-bold ${t.accent}`}>
                      {fmtTL(detail.total_spent)} ({detail.sales_count})
                    </div>
                  </div>
                </div>

                {/* Prescription Table */}
                <div>
                  <div className={`mb-2 flex items-center gap-1.5 text-[12px] font-semibold uppercase tracking-[0.04em] ${t.faint}`}>
                    <Eye className="h-3.5 w-3.5" /> Kayıtlı Reçete
                  </div>
                  <div className={`overflow-x-auto border ${t.borderStrong} ${t.subRadius}`}>
                    <table className="w-full text-center font-mono text-[12.5px]">
                      <thead>
                        <tr className={`border-b ${t.border} ${t.subtle} font-sans text-[11.5px]`}>
                          <th className="px-3 py-2 text-left" />
                          <th colSpan={3} className={`border-l ${t.border} py-2 font-bold ${t.text}`}>
                            SAĞ GÖZ
                          </th>
                          <th colSpan={3} className={`border-l-4 ${t.borderStrong} py-2 font-bold ${t.text}`}>
                            SOL GÖZ
                          </th>
                        </tr>
                        <tr className={`border-b ${t.border} ${t.subtle} font-sans text-[10.5px] ${t.faint}`}>
                          <th className="px-3 py-1.5 text-left">Tip</th>
                          <th className={`border-l ${t.border} py-1.5`}>SPH</th>
                          <th className="py-1.5">CYL</th>
                          <th className="py-1.5">AX</th>
                          <th className={`border-l-4 ${t.borderStrong} py-1.5`}>SPH</th>
                          <th className="py-1.5">CYL</th>
                          <th className="py-1.5">AX</th>
                        </tr>
                      </thead>
                      <tbody className={`divide-y ${t.border}`}>
                        <tr>
                          <td className={`px-3 py-2 text-left font-sans text-[12px] font-medium ${t.muted}`}>
                            Uzak
                          </td>
                          <td className={`border-l ${t.border} py-2`}>{rx.right_far?.sph || "—"}</td>
                          <td className="py-2">{rx.right_far?.cyl || "—"}</td>
                          <td className="py-2">{rx.right_far?.ax || "—"}</td>
                          <td className={`border-l-4 ${t.borderStrong} py-2`}>{rx.left_far?.sph || "—"}</td>
                          <td className="py-2">{rx.left_far?.cyl || "—"}</td>
                          <td className="py-2">{rx.left_far?.ax || "—"}</td>
                        </tr>
                        <tr>
                          <td className={`px-3 py-2 text-left font-sans text-[12px] font-medium ${t.muted}`}>
                            Yakın
                          </td>
                          <td className={`border-l ${t.border} py-2`}>{rx.right_near?.sph || "—"}</td>
                          <td className="py-2">{rx.right_near?.cyl || "—"}</td>
                          <td className="py-2">{rx.right_near?.ax || "—"}</td>
                          <td className={`border-l-4 ${t.borderStrong} py-2`}>{rx.left_near?.sph || "—"}</td>
                          <td className="py-2">{rx.left_near?.cyl || "—"}</td>
                          <td className="py-2">{rx.left_near?.ax || "—"}</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Purchase History */}
                <div>
                  <div className={`mb-2 flex items-center gap-1.5 text-[12px] font-semibold uppercase tracking-[0.04em] ${t.faint}`}>
                    <ReceiptText className="h-3.5 w-3.5" /> Satış Geçmişi ({detail.sales.length})
                  </div>
                  {detail.sales.length === 0 ? (
                    <div className={`border ${t.border} ${t.subRadius} py-6 text-center text-[13px] ${t.muted}`}>
                      Henüz satış kaydı yok
                    </div>
                  ) : (
                    <div className={`divide-y ${t.border} border ${t.border} ${t.subRadius}`}>
                      {detail.sales.map((s) => (
                        <div key={s.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-[13px]">
                          <div>
                            <div className="flex items-center gap-2">
                              <span className={`font-mono text-[12px] font-semibold ${t.text}`}>
                                {s.form_no}
                              </span>
                              {s.branch_name && (
                                <V3Badge
                                  skin={skin}
                                  tone={s.branch_id === 2 ? "neutral" : "primary"}
                                >
                                  {s.branch_name}
                                </V3Badge>
                              )}
                              {s.status === "CANCELLED" && (
                                <V3Badge skin={skin} tone="danger" dot>
                                  İptal
                                </V3Badge>
                              )}
                            </div>
                            <div className={`mt-0.5 text-[12px] ${t.muted}`}>
                              {s.items.map((it) => `${it.product_name_snapshot || it.brand_name} (×${it.quantity})`).join(", ")}
                            </div>
                          </div>
                          <div className="text-right">
                            <div className={`font-mono font-semibold ${t.text}`}>
                              {fmtTL(s.total_amount)}
                            </div>
                            <div className={`text-[11px] ${t.faint}`}>{fmtDate(s.created_at)}</div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </>
          ) : (
            <V3Empty skin={skin} icon={<UserRound className="h-6 w-6" />} title="Hasta seçin" />
          )}
        </V3Card>
      </div>

      {/* Create Patient Modal */}
      <V3Modal
        skin={skin}
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Yeni Hasta"
        icon={<UserRound className="h-5 w-5" />}
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <V3FormField skin={skin} label="Adı" required>
              <V3Input skin={skin} value={firstName} onChange={(e) => setFirstName(e.target.value)} required />
            </V3FormField>
            <V3FormField skin={skin} label="Soyadı" required>
              <V3Input skin={skin} value={lastName} onChange={(e) => setLastName(e.target.value)} required />
            </V3FormField>
            <V3FormField skin={skin} label="Telefon No">
              <V3Input skin={skin} value={phone} onChange={(e) => setPhone(e.target.value)} />
            </V3FormField>
            <V3FormField skin={skin} label="Adres">
              <V3Input skin={skin} value={address} onChange={(e) => setAddress(e.target.value)} />
            </V3FormField>
          </div>
          <div className={`flex justify-end gap-2 border-t ${t.border} pt-4`}>
            <V3Button skin={skin} variant="secondary" size="sm" onClick={() => setCreateOpen(false)}>
              Vazgeç
            </V3Button>
            <V3Button skin={skin} type="submit" variant="primary" size="sm" disabled={saving}>
              <Plus className="h-4 w-4" /> Kaydet
            </V3Button>
          </div>
        </form>
      </V3Modal>
    </div>
  );
}
