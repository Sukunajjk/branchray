<?php

namespace App\Http\Controllers;

use App\Models\CartItem;
use Illuminate\Http\Request;

class CartController extends Controller
{
    public function show(Request $request)
    {
        $cart = $request->user()->cart;

        return response()->json([
            'items' => $cart->items,
            'count' => $cart->items->count(),
        ]);
    }

    public function add(Request $request)
    {
        $data = $request->validate([
            'product_id' => ['required', 'exists:products,id'],
            'quantity' => ['required', 'integer', 'min:1'],
        ]);
        $item = CartItem::create($data + [
            'cart_id' => $request->user()->cart->id,
        ]);

        return response()->json(['id' => $item->id], 201);
    }

    public function remove(CartItem $item)
    {
        $item->delete();

        return response()->noContent();
    }
}
