<?php

namespace App\Services;

use App\Models\Order;
use App\Models\User;
use Illuminate\Support\Str;

class OrderService
{
    public function place(User $user, array $input): Order
    {
        $cart = $user->cart;

        return Order::create([
            'user_id' => $user->id,
            'reference' => Str::ulid(),
            'total' => $cart->items->sum('subtotal'),
            'address' => $input['address'],
            'status' => 'pending',
        ]);
    }
}
