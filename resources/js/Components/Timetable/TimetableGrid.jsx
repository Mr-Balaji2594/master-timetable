import { Fragment, useState, useEffect } from "react";
import { AlertCircle, Link2, Plus, User } from "lucide-react";
import { ShadcnBadge } from "@/Components/ui/badge";
import { ShadcnCard } from "@/Components/ui/card";
import { cn } from "@/lib/utils";

const DAYS = [
    { num: 1, short: "Day I", label: "Day I" },
    { num: 2, short: "Day II", label: "Day II" },
    { num: 3, short: "Day III", label: "Day III" },
    { num: 4, short: "Day IV", label: "Day IV" },
    { num: 5, short: "Day V", label: "Day V" },
    { num: 6, short: "Day VI", label: "Day VI" },
];

const STATUS_META = {
    pending_hod: { label: "Pending HOD", variant: "warning" },
    pending_principal: { label: "Pending Principal", variant: "default" },
    approved: { label: "Approved", variant: "success" },
    rejected: { label: "Rejected", variant: "destructive" },
};

export default function TimetableGrid({
    periods = [1, 2, 3, 4, 5, 6],
    periodTimingsMap = {},
    breaksAfterPeriod = {},
    getCellGroups,
    canInteract = false,
    canEditSlot,
    onCellClick,
    onAddClick,
    deptColor,
    activeDayFilter = "",
    hasSlots = true,
}) {
    const todayDow = new Date().getDay(); // 0=Sun, 1=Mon .. 6=Sat
    const [activeDay, setActiveDay] = useState(
        activeDayFilter
            ? Number(activeDayFilter)
            : todayDow >= 1 && todayDow <= 6
              ? todayDow
              : 1,
    );

    useEffect(() => {
        if (activeDayFilter) {
            setActiveDay(Number(activeDayFilter));
        }
    }, [activeDayFilter]);

    if (!hasSlots && !canInteract) {
        return (
            <ShadcnCard className="p-8 text-center text-sm text-slate-400">
                No timetable slots found for this selection.
            </ShadcnCard>
        );
    }

    const renderSingleCard = (s, handleClick) => {
        const editable = canEditSlot ? canEditSlot(s) : false;
        const statusInfo =
            s.status && s.status !== "approved" ? STATUS_META[s.status] : null;

        return (
            <div
                key={s.id}
                onClick={handleClick}
                title={editable ? "Click to edit" : undefined}
                className={cn(
                    "rounded-lg border p-2.5 space-y-1 text-left transition-all",
                    s.is_split
                        ? "border-amber-200 border-l-4 border-l-amber-400 bg-amber-50/40"
                        : "border-indigo-100 border-l-4 border-l-indigo-400 bg-indigo-50/50",
                    editable &&
                        (s.is_split
                            ? "cursor-pointer hover:border-amber-300 hover:bg-amber-50/70 hover:shadow-xs"
                            : "cursor-pointer hover:border-indigo-300 hover:bg-indigo-50/80 hover:shadow-xs"),
                )}
            >
                <div className="flex items-center justify-between gap-1.5 flex-wrap">
                    <span className="inline-flex items-center gap-1">
                        <span className="font-mono font-semibold text-indigo-700 text-xs">
                            {s.subject?.code || "SUB"}
                        </span>
                        {s.is_split && (
                            <ShadcnBadge className="!text-[9px] !px-1 !py-0 bg-amber-100 text-amber-800 border-amber-200 uppercase">
                                Split
                            </ShadcnBadge>
                        )}
                    </span>
                    {s.class && (
                        <ShadcnBadge
                            variant="secondary"
                            className="!text-[10px] !px-1.5 !py-0 font-medium"
                        >
                            {s.class.dept_code && (
                                <span
                                    className="inline-block w-1.5 h-1.5 rounded-full shrink-0"
                                    style={{
                                        background: deptColor(
                                            s.class.dept_code,
                                        ),
                                    }}
                                />
                            )}
                            {s.class.dept_code} · {s.class.name} · Yr{" "}
                            {s.class.year}
                        </ShadcnBadge>
                    )}
                </div>
                <div className="font-medium text-slate-900 leading-snug text-xs sm:text-sm">
                    {s.subject?.name || "—"}
                </div>
                <div className="flex items-center justify-between gap-1.5 pt-0.5">
                    {s.employee ? (
                        <span className="text-[11px] text-slate-500 truncate">
                            {s.employee.name}
                            {s.room_no ? ` • ${s.room_no}` : ""}
                        </span>
                    ) : (
                        <span className="text-[11px] text-slate-400">
                            {s.room_no || ""}
                        </span>
                    )}
                    {statusInfo && (
                        <ShadcnBadge
                            variant={statusInfo.variant}
                            className="!text-[10px] !px-1.5 !py-0 shrink-0"
                        >
                            {statusInfo.label}
                        </ShadcnBadge>
                    )}
                </div>
            </div>
        );
    };

    const renderGroupCard = (group, handleClick) => {
        if (!group.combined) {
            return renderSingleCard(group.slots[0], handleClick);
        }

        const groupId = group.slots[0].combined_group_id || group.slots[0].id;
        const primary =
            group.slots.find((x) => x.id === groupId) || group.slots[0];
        const hasMixedSubjects = group.slots.some(
            (x) => x.subject_id !== primary.subject_id,
        );
        const editable = canEditSlot ? canEditSlot(primary) : false;
        const statusInfo =
            primary.status && primary.status !== "approved"
                ? STATUS_META[primary.status]
                : null;

        return (
            <div
                key={primary.id}
                onClick={handleClick}
                title={editable ? "Click to edit combined class" : undefined}
                className={cn(
                    "rounded-lg border border-violet-200 bg-gradient-to-br from-violet-50/80 to-indigo-50/60 p-2.5 space-y-1.5 text-left transition-all",
                    editable &&
                        "cursor-pointer hover:border-indigo-400 hover:shadow-xs",
                )}
            >
                <div className="flex items-center justify-between gap-1 flex-wrap">
                    <ShadcnBadge className="!text-[10px] !px-1.5 !py-0 bg-slate-800 text-white border-slate-800 uppercase tracking-wide">
                        <Link2 className="w-2.5 h-2.5" />
                        Combined
                    </ShadcnBadge>
                    {hasMixedSubjects && (
                        <span className="inline-flex items-center gap-0.5 text-[10px] font-medium text-violet-700">
                            <AlertCircle className="w-2.5 h-2.5" />
                            Multiple subjects
                        </span>
                    )}
                </div>

                <div className="space-y-1">
                    {group.slots.map((x) => (
                        <div
                            key={x.id}
                            className="rounded-md bg-white/80 border border-indigo-100/80 px-2 py-1 space-y-0.5"
                        >
                            <div className="flex items-center justify-between gap-1 flex-wrap">
                                <span className="font-mono font-semibold text-indigo-700 text-[11px]">
                                    {x.subject?.code || "SUB"}
                                </span>
                                {x.class && (
                                    <span className="inline-flex items-center gap-1 text-[10px] font-medium text-slate-600">
                                        {x.class.dept_code && (
                                            <span
                                                className="inline-block w-1.5 h-1.5 rounded-full shrink-0"
                                                style={{
                                                    background: deptColor(
                                                        x.class.dept_code,
                                                    ),
                                                }}
                                            />
                                        )}
                                        {x.class.dept_code} · {x.class.name} ·
                                        Yr {x.class.year}
                                    </span>
                                )}
                            </div>
                            <div className="text-xs font-medium text-slate-800 leading-snug">
                                {x.subject?.name || "—"}
                            </div>
                        </div>
                    ))}
                </div>

                <div className="flex items-center justify-between gap-1.5 pt-0.5">
                    {primary.employee ? (
                        <span className="inline-flex items-center gap-1 text-[11px] text-slate-500 truncate">
                            <User className="w-3 h-3 shrink-0" />
                            {primary.employee.name}
                        </span>
                    ) : (
                        <span />
                    )}
                    {statusInfo && (
                        <ShadcnBadge
                            variant={statusInfo.variant}
                            className="!text-[10px] !px-1.5 !py-0 shrink-0"
                        >
                            {statusInfo.label}
                        </ShadcnBadge>
                    )}
                </div>
            </div>
        );
    };

    return (
        <>
            {/* Mobile Day-Tabs View */}
            <div className="md:hidden space-y-3 no-print">
                <div className="flex gap-1.5 overflow-x-auto pb-1">
                    {DAYS.map((d) => (
                        <button
                            key={d.num}
                            type="button"
                            onClick={() => setActiveDay(d.num)}
                            className={cn(
                                "px-3.5 py-2 rounded-xl text-xs font-semibold shrink-0 transition-colors cursor-pointer",
                                activeDay === d.num
                                    ? "bg-indigo-600 text-white shadow-xs"
                                    : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-50",
                            )}
                        >
                            {d.short}
                        </button>
                    ))}
                </div>

                <div className="space-y-2.5">
                    {periods.map((p) => {
                        const groups = getCellGroups(activeDay, p);
                        const handleClick = canInteract
                            ? () => onCellClick(groups, activeDay, p)
                            : undefined;

                        return (
                            <Fragment key={p}>
                                <ShadcnCard className="p-3">
                                    <div className="flex items-center justify-between mb-2">
                                        <div className="flex items-center gap-2">
                                            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                                                Period {p}
                                            </span>
                                            {periodTimingsMap[p] && (
                                                <span className="text-[11px] text-slate-400">
                                                    {periodTimingsMap[p]}
                                                </span>
                                            )}
                                        </div>
                                        {canInteract && (
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    onAddClick(activeDay, p)
                                                }
                                                className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-700 cursor-pointer"
                                            >
                                                <Plus className="w-3.5 h-3.5" />
                                                {groups.length === 0
                                                    ? "Add"
                                                    : "Add Split"}
                                            </button>
                                        )}
                                        {groups.length === 0 &&
                                            !canInteract && (
                                                <span className="text-xs text-slate-400">
                                                    Free / No class
                                                </span>
                                            )}
                                    </div>
                                    {groups.length > 0 && (
                                        <div className="space-y-2">
                                            {groups.map((g) =>
                                                renderGroupCard(
                                                    g,
                                                    canInteract
                                                        ? () =>
                                                              onCellClick(
                                                                  [g],
                                                                  activeDay,
                                                                  p,
                                                              )
                                                        : undefined,
                                                ),
                                            )}
                                        </div>
                                    )}
                                </ShadcnCard>

                                {breaksAfterPeriod[p] && (
                                    <div className="flex items-center justify-center gap-2 py-1 text-[11px] font-medium text-amber-700 bg-amber-50/80 border border-amber-200/70 rounded-lg">
                                        <span>Break</span>
                                        <span className="text-amber-600/80">
                                            {breaksAfterPeriod[p]}
                                        </span>
                                    </div>
                                )}
                            </Fragment>
                        );
                    })}
                </div>
            </div>

            {/* Desktop Full Matrix */}
            <div className="hidden md:block rounded-[14px] border border-slate-200 bg-white shadow-xs overflow-hidden print-area">
                <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-xs">
                        <thead>
                            <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase">
                                <th className="px-3 py-3 text-left w-24 font-semibold">
                                    Day
                                </th>
                                {periods.map((p) => (
                                    <Fragment key={`h-${p}`}>
                                        <th className="px-3 py-3 text-center font-semibold min-w-[155px]">
                                            <div>Period {p}</div>
                                            {periodTimingsMap[p] && (
                                                <div className="font-normal normal-case text-[11px] text-slate-400 mt-0.5">
                                                    {periodTimingsMap[p]}
                                                </div>
                                            )}
                                        </th>
                                        {breaksAfterPeriod[p] && (
                                            <th className="px-2 py-3 text-center font-semibold w-14 min-w-[56px] bg-amber-50/80 text-amber-800 border-x border-amber-200/70">
                                                <div>Break</div>
                                                <div className="font-normal normal-case text-[10px] text-amber-700/80 mt-0.5">
                                                    {breaksAfterPeriod[p]}
                                                </div>
                                            </th>
                                        )}
                                    </Fragment>
                                ))}
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200">
                            {DAYS.map((day, idx) => (
                                <tr
                                    key={day.num}
                                    className="divide-x divide-slate-200"
                                >
                                    <td className="px-3 py-3 font-semibold text-slate-800 bg-slate-50/50 whitespace-nowrap">
                                        {day.label}
                                    </td>
                                    {periods.map((pno) => {
                                        const groups = getCellGroups(
                                            day.num,
                                            pno,
                                        );
                                        const handleClick = canInteract
                                            ? () =>
                                                  onCellClick(
                                                      groups,
                                                      day.num,
                                                      pno,
                                                  )
                                            : undefined;

                                        return (
                                            <Fragment
                                                key={`c-${day.num}-${pno}`}
                                            >
                                                <td className="p-2 align-top">
                                                    {groups.length > 0 ? (
                                                        <div className="space-y-1.5">
                                                            {groups.map((g) =>
                                                                renderGroupCard(
                                                                    g,
                                                                    canInteract
                                                                        ? () =>
                                                                              onCellClick(
                                                                                  [
                                                                                      g,
                                                                                  ],
                                                                                  day.num,
                                                                                  pno,
                                                                              )
                                                                        : undefined,
                                                                ),
                                                            )}
                                                            {canInteract && (
                                                                <button
                                                                    type="button"
                                                                    onClick={() =>
                                                                        onAddClick(
                                                                            day.num,
                                                                            pno,
                                                                        )
                                                                    }
                                                                    className="w-full py-1 rounded border border-dashed border-slate-200 text-[11px] text-slate-400 hover:text-indigo-600 hover:border-indigo-300 hover:bg-indigo-50/30 flex items-center justify-center gap-1 transition-colors cursor-pointer"
                                                                    title="Add split / elective slot"
                                                                >
                                                                    <Plus className="w-3 h-3" />
                                                                    Add Slot
                                                                </button>
                                                            )}
                                                        </div>
                                                    ) : canInteract ? (
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                onAddClick(
                                                                    day.num,
                                                                    pno,
                                                                )
                                                            }
                                                            className="w-full min-h-[72px] rounded-lg border border-dashed border-transparent hover:border-indigo-300 hover:bg-indigo-50/40 flex items-center justify-center gap-1 text-slate-300 hover:text-indigo-600 transition-colors cursor-pointer text-xs font-medium"
                                                        >
                                                            <Plus className="w-3.5 h-3.5" />
                                                            Add
                                                        </button>
                                                    ) : (
                                                        <div className="text-center text-slate-300 py-5">
                                                            —
                                                        </div>
                                                    )}
                                                </td>
                                                {breaksAfterPeriod[pno] &&
                                                    idx === 0 && (
                                                        <td
                                                            rowSpan={
                                                                DAYS.length
                                                            }
                                                            className="text-center align-middle bg-amber-50/60 text-amber-800 font-semibold border-x border-amber-200/70"
                                                            style={{
                                                                writingMode:
                                                                    "vertical-rl",
                                                                transform:
                                                                    "rotate(180deg)",
                                                                letterSpacing:
                                                                    "2px",
                                                                fontSize:
                                                                    "0.75rem",
                                                            }}
                                                        >
                                                            BREAK (
                                                            {
                                                                breaksAfterPeriod[
                                                                    pno
                                                                ]
                                                            }
                                                            )
                                                        </td>
                                                    )}
                                            </Fragment>
                                        );
                                    })}
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>
        </>
    );
}
