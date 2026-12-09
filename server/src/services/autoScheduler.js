export const CANDIDATE_ROOMS = [
  'Ruang Sidang R.302 FT UTM',
  'Ruang Sidang R.303 FT UTM',
  'Ruang Sidang Utama FT-101 UTM',
  'Ruang Seminar IF-204',
];

export const CANDIDATE_SLOTS = ['09:00 WIB', '11:00 WIB', '13:30 WIB', '15:30 WIB'];

function formatIsoDate(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Generate candidate weekday dates (Mon-Fri) starting 5 weekdays ahead.
 * @param {Date} [baseDate]
 * @param {number} [count]
 * @returns {string[]}
 */
export function getCandidateWeekdays(baseDate = new Date(), count = 30, skipInitialWeekdays = 5) {
  const cursor = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate());
  let weekdaysFound = 0;

  if (skipInitialWeekdays > 0) {
    while (weekdaysFound < skipInitialWeekdays) {
      cursor.setDate(cursor.getDate() + 1);
      const day = cursor.getDay();
      if (day !== 0 && day !== 6) {
        weekdaysFound += 1;
      }
    }
  } else {
    while (cursor.getDay() === 0 || cursor.getDay() === 6) {
      cursor.setDate(cursor.getDate() + 1);
    }
  }

  const dates = [formatIsoDate(cursor)];
  while (dates.length < count) {
    cursor.setDate(cursor.getDate() + 1);
    const day = cursor.getDay();
    if (day !== 0 && day !== 6) {
      dates.push(formatIsoDate(cursor));
    }
  }
  return dates;
}

function hasLecturerOverlap(targetIds, sessionRow) {
  const sessionLecturers = new Set(
    [sessionRow.penguji_utama_id, sessionRow.penguji_anggota_id, sessionRow.ketua_penguji_id, sessionRow.dp2_id].filter(
      (id) => id !== null && id !== undefined
    )
  );
  return targetIds.some((id) => sessionLecturers.has(id));
}

/**
 * Find the earliest conflict-free exam slot across rooms and involved lecturers
 * (penguji, dosen_wali, dospem_lain) against all existing SCHEDULED sessions.
 *
 * @param {import('better-sqlite3').Database} db
 * @param {object} params
 * @param {number} [params.caseId]
 * @param {'SEMPRO'|'SIDANG'} params.jenis
 * @param {number} [params.pengujiId]
 * @param {number} [params.dosenWaliId]
 * @param {number} [params.dospemLainId]
 * @param {Date} [params.startDate]
 * @returns {{ tanggal: string, jamSlot: string, ruang: string, pengujiId: number, pengujiName: string, jenis: string }}
 */
export function scheduleExam(
  db,
  { caseId, jenis, pengujiId, dosenWaliId, dospemLainId, startDate = new Date(), useExactStartDate = false }
) {
  const caseRow = caseId == null ? null : db.prepare(
    'SELECT dp1_id, dp2_id FROM skripsi_cases WHERE id = ?'
  ).get(caseId);
  const chairId = caseRow?.dp1_id ?? dosenWaliId ?? null;
  const advisorId = caseRow?.dp2_id ?? dospemLainId ?? null;
  const lecturers = db.prepare("SELECT id, name FROM users WHERE role = 'penguji' ORDER BY id").all()
    .filter(({ id }) => id !== chairId && id !== advisorId);
  lecturers.sort((a, b) => Number(b.id === pengujiId) - Number(a.id === pengujiId));

  if (lecturers.length < 2 || (caseId != null && (!chairId || !advisorId || chairId === advisorId))) {
    throw new Error('Dua pembimbing dan dua penguji independen diperlukan untuk penjadwalan');
  }

  const scheduledSessions = db
    .prepare(
      `SELECT s.tanggal, s.jam_slot, s.ruang, COALESCE(s.penguji_utama_id, s.penguji_id) AS penguji_utama_id, s.penguji_anggota_id,
              COALESCE(s.ketua_penguji_id, c.dp1_id) AS ketua_penguji_id, COALESCE(s.dp2_id, c.dp2_id) AS dp2_id
       FROM ujian_sessions s
       JOIN skripsi_cases c ON c.id = s.case_id
       WHERE s.status = 'SCHEDULED'`
    )
    .all();

  const candidateDates = getCandidateWeekdays(startDate, 40, useExactStartDate ? 0 : 5);

  for (const tanggal of candidateDates) {
    for (const jamSlot of CANDIDATE_SLOTS) {
      const slotSessions = scheduledSessions.filter(
        (s) => s.tanggal === tanggal && s.jam_slot === jamSlot
      );
      const occupiedRooms = new Set(slotSessions.map((s) => s.ruang));
      const freeRoom = CANDIDATE_ROOMS.find((room) => !occupiedRooms.has(room));

      if (!freeRoom) {
        continue;
      }

      if (slotSessions.some((s) => hasLecturerOverlap([chairId, advisorId], s))) continue;
      const [lead, member] = lecturers.filter(({ id }) =>
        !slotSessions.some((s) => hasLecturerOverlap([id], s))
      );
      if (lead && member) {
        const getLecturer = db.prepare('SELECT id, name FROM users WHERE id = ?');
        return {
          tanggal, jamSlot, ruang: freeRoom, jenis,
          jadwal: { tanggal, jamSlot },
          pengujiId: lead.id,
          pengujiName: lead.name,
          ketua_penguji: chairId ? getLecturer.get(chairId) : null,
          dp2: advisorId ? getLecturer.get(advisorId) : null,
          penguji_utama: lead,
          penguji_anggota: member,
        };
      }
    }
  }

  throw new Error('Tidak ditemukan slot jadwal ujian bebas bentrok dalam 40 hari kerja ke depan');
}
