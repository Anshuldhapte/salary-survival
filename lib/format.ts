// Shows rupees the Indian way: ₹35,000 and ₹1,20,000.
export const rupees = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;
