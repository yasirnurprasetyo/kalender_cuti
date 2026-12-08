<?php

use App\Http\Controllers\Api\Admin\EmployeeController;
use App\Http\Controllers\Api\Admin\LeaveApprovalController;
use App\Http\Controllers\Api\Admin\LeaveBalanceController;
use App\Http\Controllers\Api\Admin\LeavePeriodController;
use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\LeaveRequestController;
use Illuminate\Support\Facades\Route;

Route::get('/', function () {
    return view('app');
});

Route::prefix('api')->group(function () {
    Route::post('/login', [AuthController::class, 'login'])->middleware('guest');

    Route::middleware('auth')->group(function () {
        Route::get('/me', [AuthController::class, 'current']);
        Route::post('/logout', [AuthController::class, 'logout']);
        Route::get('/leave-requests', [LeaveRequestController::class, 'index']);
        Route::post('/leave-requests', [LeaveRequestController::class, 'store']);
        Route::patch('/leave-requests/{leaveRequest}/review', [LeaveRequestController::class, 'review'])
            ->middleware('role:admin');

        Route::prefix('admin')->middleware('role:admin')->group(function () {
            Route::get('/employees', [EmployeeController::class, 'index']);
            Route::post('/employees', [EmployeeController::class, 'store']);
            Route::put('/employees/{employee}', [EmployeeController::class, 'update']);

            Route::get('/leave-periods', [LeavePeriodController::class, 'index']);
            Route::post('/leave-periods', [LeavePeriodController::class, 'store']);
            Route::put('/leave-periods/{leavePeriod}', [LeavePeriodController::class, 'update']);

            Route::get('/leave-balances', [LeaveBalanceController::class, 'index']);
            Route::post('/leave-balances', [LeaveBalanceController::class, 'store']);
            Route::put('/leave-balances/{leaveBalance}', [LeaveBalanceController::class, 'update']);

            Route::get('/leave-requests', [LeaveApprovalController::class, 'index']);
            Route::patch('/leave-requests/{leaveRequest}/review', [LeaveApprovalController::class, 'review']);
        });
    });
});
