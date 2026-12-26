<?php

namespace App\Http\Controllers;

use App\Http\Requests\StoreOrderRequest;
use App\Http\Resources\OrderResource;
use App\Models\Order;
use App\Services\OrderService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class OrderController extends Controller
{
    public function __construct(
        private OrderService $orders
    ) {}

    public function store(
        StoreOrderRequest $request
    ): JsonResponse {
        $order = $this->orders->place(
            $request->user(),
            $request->validated()
        );

        return response()->json([
            'id' => $order->id,
            'reference' => $order->reference,
            'status' => $order->status,
            'total' => $order->total,
        ], 201);
    }

    public function index(Request $request)
    {
        return OrderResource::collection(
            $request->user()->orders()->latest()->get()
        );
    }

    public function show(Order $order)
    {
        return new OrderResource($order);
    }

    public function update(Request $request, Order $order)
    {
        $order->update($request->validate([
            'note' => ['nullable', 'string', 'max:200'],
        ]));

        return new OrderResource($order);
    }

    public function destroy(Order $order)
    {
        $order->delete();

        return response()->noContent();
    }
}
