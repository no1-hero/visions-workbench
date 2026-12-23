def resolve_kit(unit, skills):
    """Follow unit-owned replacements only. Keep conflicting terminal targets visible for audit."""
    board = unit["abilityIds"]
    mastery = unit["masteryAbilityIds"][-1:]
    dream = (unit.get("dreamEnhancements") or {}).get("abilityIds", [])
    edges, flags = {}, []
    visited = set()
    queue = list(dict.fromkeys(board + mastery + dream))
    for owner in queue:
        if owner in visited:
            continue
        visited.add(owner)
        row = skills.get(owner, {})
        # Cast and equipped-support transformations are not permanent EX unlocks.
        if owner not in mastery + dream and row.get("slot") != 9:
            continue
        for record in row.get("replace", []):
            base, target = record.get("skill_base"), record.get("skill_after")
            if not base or base not in skills or target not in skills:
                flags.append(f"Unresolved replacement in {owner}: {base} → {target}")
                continue
            edges.setdefault(base, [])
            if target not in edges[base]:
                edges[base].append(target)
            queue.append(target)

    reached = set()
    def terminal(skill, path):
        if skill in path:
            flags.append("Replacement cycle: " + " → ".join(path + [skill]))
            return set()
        if skill not in edges:
            return {(len(path), skill)}
        reached.add(skill)
        return set().union(*(terminal(target, path + [skill]) for target in edges[skill]))

    resolved = {}
    for base in dict.fromkeys(board + mastery + dream):
        ends = terminal(base, [])
        # Mastery can upgrade both the pre-EX and post-EX forms. At max level
        # use the branch that actually applies both enhancements.
        depth = max((depth for depth, _ in ends), default=0)
        ends = {target for length,target in ends if length == depth}
        if len(ends) != 1:
            flags.append(f"Unresolved final ability for {base}: " + ", ".join(sorted(ends)))
            continue
        resolved[base] = ends.pop()
    flags.extend("Replacement base outside learned kit: " + key for key in edges if key not in reached)
    return resolved, list(dict.fromkeys(flags))
