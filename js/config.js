import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

export const SUPABASE_URL = "https://ahiwvrqmwrcgxmavksys.supabase.co";
export const SUPABASE_KEY = "sb_publishable_ZkE4mxQMrbtnf6bvqoDqzQ_-LnuHbiA";
export const SESSION_KEY = "portal_profile_session";

export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

export const REPORT_SUBJECT_ORDER = [
  "Türkçe",
  "Tarih",
  "Coğrafya",
  "Felsefe",
  "Din Kültürü ve Ahlak Bilgisi",
  "Temel Matematik",
  "Fizik",
  "Kimya",
  "Biyoloji",
  "Matematik",
  "Fen",
  "Edebiyat-Sosyal1",
  "Sosyal2"
];

export const TYT_SCORE_CONFIG = {
  baseScore: 147.47,
  weights: {
    "Türkçe": 2.841,
    "Temel Matematik": 2.877,
    "Tarih": 3.136,
    "Coğrafya": 3.136,
    "Felsefe": 3.136,
    "Din Kültürü ve Ahlak Bilgisi": 3.136,
    "Fizik": 3.128,
    "Kimya": 3.128,
    "Biyoloji": 3.128
  }
};

export function getResultsTableName(examType) {
  return String(examType || "TYT").toUpperCase() === "AYT" ? "ayt_results" : "tyt_results";
}
