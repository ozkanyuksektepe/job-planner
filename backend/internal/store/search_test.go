package store

import "testing"

func TestFold(t *testing.T) {
	cases := map[string]string{
		"Müşteri":    "musteri",
		"İSTANBUL":   "istanbul",
		"ISPARTA":    "isparta", // dotless ı from Turkish lowercasing is folded to i
		"Çağrı ÖZ":   "cagri oz",
		"Gözden Geç": "gozden gec",
	}
	for in, want := range cases {
		if got := Fold(in); got != want {
			t.Errorf("Fold(%q) = %q, want %q", in, got, want)
		}
	}
}
