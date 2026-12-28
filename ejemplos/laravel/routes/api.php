<?php

use App\Models\Tarea;
use Illuminate\Support\Facades\Route;

Route::get('/tareas', fn () => Tarea::all());
