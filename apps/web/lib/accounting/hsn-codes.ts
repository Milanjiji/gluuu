export interface HsnCodeEntry {
  code: string;
  description: string;
  gstRate: number;
  kind: "goods" | "service";
}

export const COMMON_HSN_CODES: HsnCodeEntry[] = [
  // Groceries, Food & FMCG
  { code: "1006", description: "Rice (packaged / branded)", gstRate: 5, kind: "goods" },
  { code: "1101", description: "Wheat or meslin flour (atta / maida)", gstRate: 5, kind: "goods" },
  { code: "1507", description: "Edible vegetable oils", gstRate: 5, kind: "goods" },
  { code: "1701", description: "Cane or beet sugar", gstRate: 5, kind: "goods" },
  { code: "0902", description: "Tea (packaged)", gstRate: 5, kind: "goods" },
  { code: "0901", description: "Coffee", gstRate: 5, kind: "goods" },
  { code: "1905", description: "Biscuits, bread, cakes & bakery items", gstRate: 18, kind: "goods" },
  { code: "2106", description: "Food preparations & namkeen / snacks", gstRate: 12, kind: "goods" },
  { code: "2201", description: "Mineral & packaged drinking water", gstRate: 18, kind: "goods" },
  { code: "2202", description: "Aerated drinks & juices", gstRate: 28, kind: "goods" },

  // Apparel, Textiles & Footwear
  { code: "6109", description: "T-shirts, singlets & vests (knitted)", gstRate: 12, kind: "goods" },
  { code: "6203", description: "Men's trousers, suits & shirts", gstRate: 12, kind: "goods" },
  { code: "6204", description: "Women's dresses, kurtis & sarees", gstRate: 12, kind: "goods" },
  { code: "5208", description: "Woven cotton fabrics", gstRate: 5, kind: "goods" },
  { code: "6403", description: "Footwear (leather / sports / casual)", gstRate: 12, kind: "goods" },
  { code: "4202", description: "Bags, backpacks, wallets & travel luggage", gstRate: 18, kind: "goods" },

  // Cosmetics, Pharmacy & Personal Care
  { code: "3004", description: "Medicines & pharmaceuticals", gstRate: 12, kind: "goods" },
  { code: "3304", description: "Beauty, skincare & makeup products", gstRate: 18, kind: "goods" },
  { code: "3305", description: "Hair oil, shampoo & hair care", gstRate: 18, kind: "goods" },
  { code: "3401", description: "Soaps & bathing bars", gstRate: 18, kind: "goods" },
  { code: "3402", description: "Detergents & cleaning preparations", gstRate: 18, kind: "goods" },

  // Electronics, Mobiles & Appliances
  { code: "8517", description: "Mobile phones, smartphones & telecom gear", gstRate: 18, kind: "goods" },
  { code: "8471", description: "Laptops, computers & tablets", gstRate: 18, kind: "goods" },
  { code: "8504", description: "Chargers, adapters & power banks", gstRate: 18, kind: "goods" },
  { code: "8518", description: "Headphones, earphones & speakers", gstRate: 18, kind: "goods" },
  { code: "8528", description: "TVs, monitors & display screens", gstRate: 28, kind: "goods" },
  { code: "8536", description: "Electrical switches, sockets & plugs", gstRate: 18, kind: "goods" },
  { code: "8539", description: "LED bulbs, tubes & lighting", gstRate: 12, kind: "goods" },
  { code: "8414", description: "Fans, exhausts & air pumps", gstRate: 18, kind: "goods" },

  // Hardware, Home, Kitchen & Furniture
  { code: "7318", description: "Screws, bolts, nuts & fasteners", gstRate: 18, kind: "goods" },
  { code: "7323", description: "Stainless steel kitchenware & utensils", gstRate: 12, kind: "goods" },
  { code: "6912", description: "Ceramic mugs, plates & tableware", gstRate: 12, kind: "goods" },
  { code: "3924", description: "Plastic household & kitchen containers", gstRate: 18, kind: "goods" },
  { code: "9403", description: "Wooden & metal furniture", gstRate: 18, kind: "goods" },
  { code: "3208", description: "Paints, varnishes & coatings", gstRate: 18, kind: "goods" },
  { code: "2523", description: "Cement", gstRate: 28, kind: "goods" },

  // Stationery, Books & Packaging
  { code: "4820", description: "Notebooks, registers & diaries", gstRate: 12, kind: "goods" },
  { code: "4901", description: "Printed books & newspapers", gstRate: 0, kind: "goods" },
  { code: "9608", description: "Pens, markers & stationery", gstRate: 18, kind: "goods" },
  { code: "4819", description: "Cardboard boxes & packaging cartons", gstRate: 18, kind: "goods" },

  // Common SAC Codes (Services)
  { code: "998314", description: "IT consulting & software development", gstRate: 18, kind: "service" },
  { code: "998313", description: "IT support & maintenance services", gstRate: 18, kind: "service" },
  { code: "998361", description: "Advertising & digital marketing services", gstRate: 18, kind: "service" },
  { code: "996511", description: "Goods transport / courier & delivery", gstRate: 18, kind: "service" },
  { code: "9954", description: "Construction & repair services", gstRate: 18, kind: "service" },
  { code: "9987", description: "Maintenance, repair & installation", gstRate: 18, kind: "service" },
  { code: "997212", description: "Commercial rent / leasing", gstRate: 18, kind: "service" },
  { code: "996331", description: "Restaurant / food catering services", gstRate: 5, kind: "service" },
];

export function searchHsnCodes(queryStr: string): HsnCodeEntry[] {
  const q = queryStr.trim().toLowerCase();
  if (!q) return COMMON_HSN_CODES;
  return COMMON_HSN_CODES.filter(
    (entry) =>
      entry.code.toLowerCase().includes(q) ||
      entry.description.toLowerCase().includes(q)
  );
}
