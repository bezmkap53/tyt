import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

export const SUPABASE_URL = "https://ahiwvrqmwrcgxmavksys.supabase.co";
export const SUPABASE_KEY = "sb_publishable_ZkE4mxQMrbtnf6bvqoDqzQ_-LnuHbiA";
export const SESSION_KEY = "portal_profile_session";

export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

export const TAB_META = {
  overview: { title: "Genel Bakış", subtitle: "Oturum kapsamınız ve aktif dönem bilgisi" },
  users: { title: "Kullanıcılar", subtitle: "Yeni kullanıcı ekleme ve profil yönetimi" },
  years: { title: "Eğitim Öğretim Yılı", subtitle: "Doğrudan Supabase kayıt ve aktif dönem yönetimi" },
  exams: { title: "Sınavlar", subtitle: "TYT / AYT sınav tanımları ve listesi" },
  "answer-key": { title: "Cevap Anahtarı", subtitle: "A ve B kitapçığı soru anahtarları" },
  results: { title: "Sonuç Yükle", subtitle: "Excel sonuç yükleme, net/puan ve kapsam bazlı özet" },
  analysis: { title: "Analiz", subtitle: "Ders bazlı net ortalamaları, ilçe ve okul sıralamaları" }
};

export const TYT_SUBJECTS = [
  { key: "turkce", label: "Türkçe", group: "Türkçe", max: 40, aliases: ["turkce", "tr", "tur", "tyt turkce", "tyt_turkce"] },
  { key: "temel_matematik", label: "Temel Matematik", group: "Temel Matematik", max: 40, aliases: ["temel_matematik", "temel matematik", "matematik", "mat", "temel_mat", "tyt matematik", "tyt mat", "tmat"] },
  { key: "tarih", label: "Tarih", group: "Sosyal Bilimler", max: 5, aliases: ["tarih", "tar", "sos tarih"] },
  { key: "cografya", label: "Coğrafya", group: "Sosyal Bilimler", max: 5, aliases: ["cografya", "cog", "sos cografya"] },
  { key: "felsefe", label: "Felsefe", group: "Sosyal Bilimler", max: 5, aliases: ["felsefe", "fel", "sos felsefe"] },
  { key: "din_kulturu", label: "Din Kültürü ve Ahlak Bilgisi", group: "Sosyal Bilimler", max: 5, aliases: ["din_kulturu", "din kulturu", "din kulturu ve ahlak bilgisi", "dkab", "din"] },
  { key: "fizik", label: "Fizik", group: "Fen Bilimleri", max: 7, aliases: ["fizik", "fiz", "fen fizik"] },
  { key: "kimya", label: "Kimya", group: "Fen Bilimleri", max: 7, aliases: ["kimya", "kim", "fen kimya"] },
  { key: "biyoloji", label: "Biyoloji", group: "Fen Bilimleri", max: 6, aliases: ["biyoloji", "biy", "biyo", "fen biyoloji"] }
];

export const AYT_SUBJECTS = [
  { key: "matematik", label: "Matematik", group: "Matematik", max: 40, aliases: ["matematik", "mat", "ayt matematik", "ayt mat"] },
  { key: "fen", label: "Fen", group: "Fen", max: 40, aliases: ["fen", "fen_bilimleri", "fen bilimleri", "ayt fen"] },
  { key: "edebiyat_sosyal1", label: "Edebiyat-Sosyal1", group: "Edebiyat-Sosyal1", max: 40, aliases: ["edebiyat_sosyal1", "tde_sos1", "edebiyat", "tde", "sos1", "edebiyat sosyal1"] },
  { key: "sosyal2", label: "Sosyal2", group: "Sosyal2", max: 40, aliases: ["sosyal2", "sos2", "sosyal 2"] }
];

export const SUBJECT_ORDER = [
  "Türkçe",
  "Tarih",
  "Coğrafya",
  "Felsefe",
  "Din Kültürü ve Ahlak Bilgisi",
  "Temel Matematik",
  "Matematik",
  "Fizik",
  "Kimya",
  "Biyoloji",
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
