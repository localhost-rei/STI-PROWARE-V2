<?php

namespace App\Http\Controllers\Api\V1\Specialist;

use App\Actions\FreeUniforms\GiveRestOfFreeUniform;
use App\Actions\FreeUniforms\RecordFreeUniformGroup;
use App\Http\Controllers\Controller;
use App\Http\Requests\FilterFreeUniformsRequest;
use App\Http\Requests\GiveRestOfFreeUniformRequest;
use App\Http\Requests\RecordFreeUniformGroupRequest;
use App\Models\FreeUniformStudent;
use App\Services\FreeUniforms\FreeUniformScreens;
use App\Services\FreeUniforms\PromoRules;
use Illuminate\Http\JsonResponse;

/**
 * The Specialist's Free Uniforms on the phone (29 Dec 2026), the website's
 * page: the groups under All Groups, Pending and All Given with the search,
 * a group's students with Give Now for a piece still to give, and Record a
 * Group. Uniform Sets and Export to Excel stay on the website.
 */
class FreeUniformController extends Controller
{
    /**
     * The groups of one tab, 20 a page, with each tab's count (following the
     * search) and how many students still wait for a piece.
     */
    public function index(FilterFreeUniformsRequest $request): JsonResponse
    {
        $search = $request->search();
        $groups = FreeUniformScreens::groups($search, $request->show());

        return response()->json([
            ...$groups->toArray(),
            'counts' => array_combine(
                FilterFreeUniformsRequest::SHOWS,
                array_map(fn (string $show): int => FreeUniformScreens::groups($search, $show)->total(), FilterFreeUniformsRequest::SHOWS),
            ),
            'summary' => FreeUniformScreens::summary(),
        ]);
    }

    /**
     * One group: each student's set, what was given and what is still to give.
     */
    public function show(int $group): JsonResponse
    {
        $details = FreeUniformScreens::details($group);

        abort_if($details === null, 404);

        return response()->json($details);
    }

    /**
     * What Record a Group needs: the uniform sets with their sizes in stock,
     * the fewest and the most students in a group, and today.
     */
    public function form(): JsonResponse
    {
        return response()->json([
            'sets' => FreeUniformScreens::sets(),
            'group_size' => PromoRules::groupSize(),
            'max_students' => RecordFreeUniformGroupRequest::MAX_STUDENTS,
            'today' => now()->toDateString(),
        ]);
    }

    public function store(RecordFreeUniformGroupRequest $request, RecordFreeUniformGroup $recordGroup): JsonResponse
    {
        $result = $recordGroup->handle(
            $request->user(),
            (string) $request->validated('enrolled_on'),
            $request->note(),
            $request->students(),
        );

        return response()->json([
            'message' => FreeUniformScreens::recordedMessage(count($request->students()), $result),
            'still_to_give' => $result['still_to_give'],
        ], 201);
    }

    /**
     * Give a student the pieces of their set that were out of stock.
     */
    public function giveRest(GiveRestOfFreeUniformRequest $request, FreeUniformStudent $student, GiveRestOfFreeUniform $giveRest): JsonResponse
    {
        $result = $giveRest->handle($student, $request->user());

        return response()->json([
            'message' => FreeUniformScreens::givenMessage($student->name, $result),
            'still_to_give' => $result['still_to_give'],
        ]);
    }
}
