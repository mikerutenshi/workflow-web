/**
 * The old program's KOTA (free text) → the new Customer.city (a Cities enum
 * value) and Customer.town (free text below city level). Covers every value
 * used by a customer who has ordered; the extract stops on a value missing
 * here, so nothing is guessed. Keys are the old text in upper case with
 * spaces collapsed.
 *
 * - city: null when the old text is not a place (an address fragment, an
 *   island, a province); the customer imports without a city.
 * - toAddress: the old text is part of the address; it is appended to it.
 * - review: the mapping is a guess worth checking; reported by the extract.
 *
 * Every city used here must exist in src/models/cities.enum.ts (checked by
 * dos-customers.spec.ts).
 */
export interface DosCity {
  city: string | null;
  town?: string;
  toAddress?: true;
  review?: string;
}

export const DOS_CITY_MAP: Record<string, DosCity> = {
  // Already a Cities value (spelling fixed where needed).
  BALIKPAPAN: { city: 'Balikpapan' },
  BANDUNG: { city: 'Bandung' },
  BDG: { city: 'Bandung' },
  BANJAR: { city: 'Banjar' },
  BEKASI: { city: 'Bekasi' },
  'BEKASI TIMUR': { city: 'Bekasi', town: 'Bekasi Timur' },
  BENGKULU: { city: 'Bengkulu' },
  BINJAI: { city: 'Binjai' },
  BLITAR: { city: 'Blitar' },
  BOGOR: { city: 'Bogor' },
  'BUKIT TINGGI': { city: 'Bukittinggi' },
  BUKITTINGGI: { city: 'Bukittinggi' },
  CILEGON: { city: 'Cilegon' },
  CIMAHI: { city: 'Cimahi' },
  DENPASAR: { city: 'Denpasar' },
  'NO.100 DENPASAR': { city: 'Denpasar', toAddress: true },
  JAKARTA: { city: 'Jakarta' },
  'JAKARTA PUSAT': { city: 'Jakarta', town: 'Jakarta Pusat' },
  JAMBI: { city: 'Jambi' },
  KEDIRI: { city: 'Kediri' },
  MAGELANG: { city: 'Magelang' },
  MAKASAR: { city: 'Makassar' },
  MALANG: { city: 'Malang' },
  MEDAN: { city: 'Medan' },
  MOJOKERTO: { city: 'Mojokerto' },
  PADANG: { city: 'Padang' },
  PALEMBANG: { city: 'Palembang' },
  PALU: { city: 'Palu' },
  PEKALONGAN: { city: 'Pekalongan' },
  'PEKAN BARU': { city: 'Pekanbaru' },
  PEKANBARU: { city: 'Pekanbaru' },
  PURWAKARTA: { city: 'Purwakarta' },
  SALATIGA: { city: 'Salatiga' },
  SAMARINDA: { city: 'Samarinda' },
  SEMARANG: { city: 'Semarang' },
  SERANG: { city: 'Serang' },
  SOLO: { city: 'Surakarta', town: 'Solo' },
  SUBANG: { city: 'Subang' },
  SUKABUMI: { city: 'Sukabumi' },
  SURABAYA: { city: 'Surabaya' },
  TANGERANG: { city: 'Tangerang' },
  'TANJUNG KARANG': { city: 'Bandar Lampung', town: 'Tanjung Karang' },
  TASIK: { city: 'Tasikmalaya' },
  TASIKMALAYA: { city: 'Tasikmalaya' },
  TEGAL: { city: 'Tegal' },
  YOGYAKARTA: { city: 'Yogyakarta' },
  YOGYAKATA: { city: 'Yogyakarta' },

  // Regencies added to Cities for these customers.
  BANJARNEGARA: { city: 'Banjarnegara' },
  CIANJUR: { city: 'Cianjur' },
  CILACAP: { city: 'Cilacap' },
  GARUT: { city: 'Garut' },
  JOMBANG: { city: 'Jombang' },
  KARAWANG: { city: 'Karawang' },
  KERAWANG: { city: 'Karawang' },
  KEBUMEN: { city: 'Kebumen' },
  KUDUS: { city: 'Kudus' },
  KUNINGAN: { city: 'Kuningan' },
  MAJALENGKA: { city: 'Majalengka' },
  'PASAMAN BARAT': { city: 'Pasaman Barat' },
  PEMALANG: { city: 'Pemalang' },
  PURBALINGGA: { city: 'Purbalingga' },
  PURWOREJO: { city: 'Purworejo' },
  SIDOARJO: { city: 'Sidoarjo' },
  SRAGEN: { city: 'Sragen' },
  SUMEDANG: { city: 'Sumedang' },
  'SUMEDANG UTARA': { city: 'Sumedang', town: 'Sumedang Utara' },
  'TABANAN,BALI': { city: 'Tabanan' },
  'TABANAN-BALI': { city: 'Tabanan' },
  TEMANGGUNG: { city: 'Temanggung' },
  WONOSOBO: { city: 'Wonosobo' },
  WOWNOSOBO: { city: 'Wonosobo' },

  // Towns: their regency, the town kept.
  AJIBARANG: { city: 'Banyumas', town: 'Ajibarang' },
  'AL.CILEUNGSI': { city: 'Bogor', town: 'Cileungsi' },
  ARJAWINANGUN: { city: 'Cirebon', town: 'Arjawinangun' },
  'ATANGBUA(NTT)': { city: 'Belu', town: 'Atambua' },
  BATUSANGKAR: { city: 'Tanah Datar', town: 'Batusangkar' },
  'CICURUG-SUKABUM': { city: 'Sukabumi', town: 'Cicurug' },
  CIKAJANG: { city: 'Garut', town: 'Cikajang' },
  CIKAMPEK: { city: 'Karawang', town: 'Cikampek' },
  CILEUNGSI: { city: 'Bogor', town: 'Cileungsi' },
  CIPANAS: { city: 'Cianjur', town: 'Cipanas' },
  'CIPARAY(BANDUNG': { city: 'Bandung', town: 'Ciparay' },
  GOMBONG: { city: 'Kebumen', town: 'Gombong' },
  JATIBARANG: {
    city: 'Indramayu',
    town: 'Jatibarang',
    review: 'Jatibarang is in Indramayu and in Brebes',
  },
  KADIPATEN: { city: 'Majalengka', town: 'Kadipaten' },
  KAWALI: { city: 'Ciamis', town: 'Kawali' },
  KOTABUMI: { city: 'Lampung Utara', town: 'Kotabumi' },
  LEMBANG: { city: 'Bandung Barat', town: 'Lembang' },
  LIMBANGAN: { city: 'Garut', town: 'Limbangan' },
  MAJALAYA: { city: 'Bandung', town: 'Majalaya' },
  MAJENANG: { city: 'Cilacap', town: 'Majenang' },
  'MUARA BUNGO': { city: 'Bungo', town: 'Muara Bungo' },
  MUARABUNGO: { city: 'Bungo', town: 'Muara Bungo' },
  'NGU.CIBINONG': { city: 'Bogor', town: 'Cibinong' },
  PADALARANG: { city: 'Bandung Barat', town: 'Padalarang' },
  PARAKAN: { city: 'Temanggung', town: 'Parakan' },
  PARUNG: { city: 'Bogor', town: 'Parung' },
  'PASAR TAGOG': {
    city: 'Bandung Barat',
    town: 'Padalarang',
    toAddress: true,
  },
  'PELABUHAN RATU': { city: 'Sukabumi', town: 'Pelabuhan Ratu' },
  PLERED: {
    city: 'Purwakarta',
    town: 'Plered',
    review: 'Plered is in Purwakarta and in Cirebon',
  },
  PURWOKERTO: { city: 'Banyumas', town: 'Purwokerto' },
  RANCAEKEK: { city: 'Bandung', town: 'Rancaekek' },
  RANGKASBITUNG: { city: 'Lebak', town: 'Rangkasbitung' },
  SINGAPARNA: { city: 'Tasikmalaya', town: 'Singaparna' },

  // Not a place: imported without a city.
  BALI: { city: null, review: 'an island, not a city' },
  LOMBOK: { city: null, review: 'an island, not a city' },
  'SUMATRA SELATAN': { city: null, review: 'a province, not a city' },
  'DPN B.MANDIRI': { city: null, toAddress: true },
  'JL NAROGONG': { city: null, toAddress: true },
  'KOMPLEK PIK': {
    city: 'Jakarta',
    toAddress: true,
    review: 'PIK is Pantai Indah Kapuk, Jakarta Utara',
  },
  'NO.57-58': { city: null, toAddress: true },
};
