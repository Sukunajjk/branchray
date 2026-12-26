<?php

namespace App\Http\Controllers;

use App\Models\Product;

class ProductController extends Controller
{
    public function index()
    {
        $products = Product::where('available', true)->get();

        return response()->json(['items' => $products]);
    }

    public function show(Product $product)
    {
        return response()->json([
            'name' => $product->name,
            'price' => $product->price,
            'description' => $product->description,
        ]);
    }
}
