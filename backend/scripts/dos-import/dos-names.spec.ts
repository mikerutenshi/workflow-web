import { ADDRESS_RULES, CUSTOMER_NAME_RULES, niceName } from './dos-names';

describe('niceName', () => {
  it.each([
    ['K.MILL BLACK', 'K.Mill Black'],
    ['SOL  AD35 NBK', 'Sol AD35 NBK'],
    ['PU  MATTE', 'PU Matte'],
    ['N.HTM+BS', 'N.HTM+BS'],
  ])('material %s → %s', (raw, nice) => {
    expect(niceName(raw)).toBe(nice);
  });

  it.each([
    ['ROMA (GOMBONG)', 'Roma (Gombong)'],
    ['TOKO UD.PUTRA TS', 'Toko UD.Putra TS'],
    ['ANGKASA JAYA (PM)', 'Angkasa Jaya (PM)'],
    ['SUMBER REJEKI II', 'Sumber Rejeki II'],
    ["VALENTINE'S (PADANG)", "Valentine's (Padang)"],
    ['DR CARLOS(SMG)/GINTING', 'Dr Carlos(SMG)/Ginting'],
    ['39 (GARUT)', '39 (Garut)'],
    ['VIVI', 'Vivi'],
    ['ANGKASA JAYA (IS)', 'Angkasa Jaya (IS)'],
    ['DR.CARLOS (ADM)', 'Dr.Carlos (ADM)'],
    ['AMAZON (AHIS)', 'Amazon (Ahis)'],
    ['DUNIA SEPATU(DLM KAUM)', 'Dunia Sepatu(DLM Kaum)'],
  ])('customer %s → %s', (raw, nice) => {
    expect(niceName(raw, CUSTOMER_NAME_RULES)).toBe(nice);
  });

  it.each([
    ['JL.DR.RAJIMAN NO.151 SOLO', 'Jl.Dr.Rajiman No.151 Solo'],
    ['JL.A.YANI NO.141 A/143', 'Jl.A.Yani No.141 A/143'],
    ['JL.GUNUNG SAHARI VII B/1A/2E', 'Jl.Gunung Sahari VII B/1A/2E'],
    [
      'JL.RAYA BANDUNG-GARUT KM21, DPN B.MANDIRI',
      'Jl.Raya Bandung-Garut KM21, Dpn B.Mandiri',
    ],
    ['PASAR BARU LT.2 BLK C RT 01/RW 03', 'Pasar Baru Lt.2 Blk C RT 01/RW 03'],
    ['ITC CEMPAKA MAS LT.DASAR', 'ITC Cempaka Mas Lt.Dasar'],
    ['JL.TERUSAN (GG.MAWAR)', 'Jl.Terusan (Gg.Mawar)'],
  ])('address %s → %s', (raw, nice) => {
    expect(niceName(raw, ADDRESS_RULES)).toBe(nice);
  });
});
