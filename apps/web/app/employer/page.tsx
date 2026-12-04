"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, BriefcaseBusiness, Plus, Users, Clock, CheckCircle2 } from "lucide-react";
import { usePreferences } from "@/components/app-preferences";
import { AddVacancyModal } from "@/components/add-vacancy-modal";
import { fetchEmployerVacanciesFromDB, type Vacancy } from "@/lib/vacancies-store";

export default function Employer() {
  const { t } = usePreferences();
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [createdNotice, setCreatedNotice] = useState(false);
  const [vacancies, setVacancies] = useState<Vacancy[]>([]);
  const [vacanciesLoading, setVacanciesLoading] = useState(true);
  const [vacanciesError, setVacanciesError] = useState("");

  const loadVacancies = async () => {
    setVacanciesLoading(true);
    try {
      setVacancies(await fetchEmployerVacanciesFromDB());
      setVacanciesError("");
    } catch (error) {
      setVacanciesError(error instanceof Error ? error.message : "Не удалось загрузить вакансии");
    } finally {
      setVacanciesLoading(false);
    }
  };

  useEffect(() => {
    void loadVacancies();
  }, []);

  return (
    <main className="mx-auto min-h-[calc(100vh-72px)] max-w-7xl px-5 py-10 lg:px-8">
      {createdNotice && (
        <div className="mb-6 flex items-center gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm font-bold text-emerald-900 animate-in fade-in">
          <CheckCircle2 size={18} className="text-emerald-600" />
          <span>{t("vacancyCreated")}</span>
        </div>
      )}

      <p className="text-sm font-bold text-brand">{t("employerCabinet")}</p>
      <h1 className="mt-2 text-4xl font-black">{t("findSpecialists")}</h1>
      <p className="mt-2 text-slate-500">{t("employerIntro")}</p>

      <div className="mt-8 grid gap-5 md:grid-cols-2">
        <section className="rounded-3xl border border-slate-200 bg-white p-7 shadow-soft">
          <div className="grid h-12 w-12 place-items-center rounded-2xl bg-emerald-50 text-brand">
            <BriefcaseBusiness size={22} />
          </div>
          <h2 className="mt-5 text-xl font-black">{t("yourJobs")}</h2>
          <p className="mt-2 text-sm text-slate-500">
            Создавайте вакансии вашей компании. Перед публикацией их проверит администратор портала.
          </p>
          <button
            type="button"
            onClick={() => setIsAddOpen(true)}
            className="mt-6 inline-flex items-center gap-2 rounded-full bg-ink px-6 py-3 text-sm font-bold text-white hover:bg-brand transition-colors"
          >
            <Plus size={16} />
            {t("createJob")}
          </button>
        </section>

        <section className="rounded-3xl border border-slate-200 bg-white p-7 shadow-soft">
          <div className="grid h-12 w-12 place-items-center rounded-2xl bg-emerald-50 text-brand">
            <Users size={22} />
          </div>
          <h2 className="mt-5 text-xl font-black">{t("candidates")}</h2>
          <p className="mt-2 text-sm text-slate-500">
            Просматривайте актуальные вакансии региона и рынок специалистов.
          </p>
          <Link
            href="/jobs"
            className="mt-6 inline-flex items-center gap-2 font-bold text-brand hover:underline"
          >
            {t("viewMarket")} <ArrowRight size={17} />
          </Link>
        </section>
      </div>

      <section className="mt-10">
        <div className="flex items-center gap-2">
          <Clock size={18} className="text-brand" />
          <h2 className="text-xl font-black">{t("yourJobs")}</h2>
        </div>
        {vacanciesLoading ? (
          <p className="mt-4 text-sm text-slate-500">Загрузка вакансий...</p>
        ) : vacanciesError ? (
          <p role="alert" className="mt-4 rounded-xl bg-red-50 p-4 text-sm text-red-700">
            {vacanciesError}
          </p>
        ) : vacancies.length ? (
          <div className="mt-4 grid gap-3 md:grid-cols-2">
            {vacancies.map((vacancy) => (
              <article key={vacancy.id} className="rounded-2xl border border-slate-200 bg-white p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-bold">{vacancy.title}</h3>
                  <span className={`rounded-full px-3 py-1 text-xs font-bold ${
                    vacancy.moderationStatus === "APPROVED"
                      ? "bg-emerald-100 text-emerald-800"
                      : vacancy.moderationStatus === "REJECTED"
                      ? "bg-red-100 text-red-800"
                      : "bg-amber-100 text-amber-900"
                  }`}>
                    {vacancy.moderationStatus === "APPROVED"
                      ? "Опубликована"
                      : vacancy.moderationStatus === "REJECTED"
                      ? "Отклонена"
                      : "На модерации"}
                  </span>
                </div>
                <p className="mt-2 text-sm text-slate-500">{vacancy.company} · {vacancy.city} · {vacancy.salary}</p>
                {vacancy.moderationComment && (
                  <p className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">{vacancy.moderationComment}</p>
                )}
              </article>
            ))}
          </div>
        ) : (
          <p className="mt-4 rounded-2xl border border-dashed border-slate-300 p-6 text-sm text-slate-500">
            У вас пока нет вакансий. Создайте первую вакансию, чтобы найти специалистов.
          </p>
        )}
      </section>

      <AddVacancyModal
        isOpen={isAddOpen}
        onClose={() => setIsAddOpen(false)}
        onCreated={() => {
          setCreatedNotice(true);
          setTimeout(() => setCreatedNotice(false), 5000);
          void loadVacancies();
        }}
      />
    </main>
  );
}
