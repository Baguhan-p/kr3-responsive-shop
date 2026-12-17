package main

import (
	"fmt"
	"math"
	"strings"
)

// CartItem описывает один цифровой товар в корзине KeyVault.
type CartItem struct {
	Title string
	Price float64
}

// CalculateSteamDiscount рассчитывает комиссию, скидку на комиссию и итоговую сумму
// при пополнении баланса Steam. Обычная комиссия — 6%, по промокоду STEAM0 — скидка 50% (комиссия 3%).
func CalculateSteamDiscount(amount float64, promoCode string) (commission float64, discount float64, total float64) {
	if amount <= 0 {
		return 0, 0, 0
	}
	baseCommission := math.Round(amount * 0.06)
	if strings.EqualFold(strings.TrimSpace(promoCode), "STEAM0") {
		discount = math.Round(baseCommission * 0.5)
	}
	commission = baseCommission - discount
	total = amount + commission
	return commission, discount, total
}

// CalculateCartTotal подсчитывает итоговую сумму корзины и количество товаров в ней.
func CalculateCartTotal(items []CartItem) (total float64, count int) {
	for _, item := range items {
		if item.Price > 0 {
			total += item.Price
			count++
		}
	}
	return math.Round(total*100) / 100, count
}

func main() {
	fmt.Println("=== KeyVault Go: расчёты для маркетплейса ===")

	// Функция 1: расчёт скидки на пополнение Steam
	steamAmount := 2500.0
	commStd, discStd, totalStd := CalculateSteamDiscount(steamAmount, "")
	fmt.Printf("1) Steam %.0f ₽ (без промокода): комиссия %.0f ₽, скидка %.0f ₽, к оплате %.0f ₽\n",
		steamAmount, commStd, discStd, totalStd)

	commPromo, discPromo, totalPromo := CalculateSteamDiscount(steamAmount, "STEAM0")
	fmt.Printf("   Steam %.0f ₽ (промокод STEAM0): комиссия %.0f ₽, скидка %.0f ₽, к оплате %.0f ₽\n",
		steamAmount, commPromo, discPromo, totalPromo)

	// Функция 2: подсчёт итоговой суммы корзины
	cart := []CartItem{
		{Title: "Подписка Claude Pro (1 мес.)", Price: 1990},
		{Title: "Ключ Windows 10/11 Pro/Home", Price: 890},
		{Title: "Discord Nitro Full + Boosts", Price: 1490},
	}

	cartTotal, itemCount := CalculateCartTotal(cart)
	fmt.Printf("\n2) Корзина KeyVault (%d товара):\n", itemCount)
	for i, item := range cart {
		fmt.Printf("   %d. %s — %.0f ₽\n", i+1, item.Title, item.Price)
	}
	fmt.Printf("   Итоговая сумма корзины: %.0f ₽\n", cartTotal)
}
