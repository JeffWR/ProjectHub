<script>
    import { fade, fly } from 'svelte/transition';
    import { X, Check } from 'lucide-svelte';
    import Stepper from '$lib/components/ui/Stepper.svelte';

    export let isOpen = false;
    export let taskToEdit = null; // NEW: Accepts a task object
    export let onSave;
    export let onClose;

    let title = '';
    let description = '';
    let priority = 'Medium';
    let estTime = 25;

    const priorities = [
        { name: 'Low', color: '#3ecf8e' },
        { name: 'Medium', color: '#f5a524' },
        { name: 'High', color: '#f2545b' }
    ];

    // Reactive: Update form fields when taskToEdit changes
    $: if (taskToEdit) {
        title = taskToEdit.title;
        description = taskToEdit.description;
        priority = taskToEdit.priority;
        estTime = taskToEdit.estTime;
    } else if (!isOpen) {
        // Only clear form when modal is fully closed
        reset(); 
    }

    function handleSave() {
        if (!title.trim()) return;
        
        // Pass back ID if editing, otherwise just the new data
        onSave({ 
            id: taskToEdit?.id, 
            title, description, priority, estTime 
        });
        
        reset();
    }

    function reset() {
        title = ''; description = ''; priority = 'Medium'; estTime = 25;
    }
</script>

{#if isOpen}
    <div class="backdrop" transition:fade>
        <div class="modal" transition:fly={{ y: 20 }}>
            <div class="header">
                <h2>{taskToEdit ? 'Edit Task' : 'Create New Task'}</h2>
                <button class="close-btn" on:click={onClose}><X size={20}/></button>
            </div>

            <div class="form-body">
                <label>Task Name
                    <input type="text" bind:value={title} placeholder="e.g. Design Homepage" autofocus />
                </label>

                <label>Description
                    <textarea bind:value={description} rows="2" placeholder="Add details..."></textarea>
                </label>

                <div class="row">
                    <div class="lbl">Priority
                        <div class="prio-selector">
                            {#each priorities as p}
                                <button 
                                    class:selected={priority === p.name}
                                    style="--p-color: {p.color}"
                                    on:click={() => priority = p.name}
                                >
                                    {p.name}
                                </button>
                            {/each}
                        </div>
                    </div>

                    <div class="lbl">Est. time
                        <Stepper label="Estimated minutes" bind:value={estTime} min={5} max={240} step={5} suffix="min" />
                    </div>
                </div>
            </div>

            <div class="footer">
                <button class="save-btn" on:click={handleSave}>
                    {taskToEdit ? 'Save Changes' : 'Create Task'} <Check size={18}/>
                </button>
            </div>
        </div>
    </div>
{/if}

<style>
    .backdrop { position: fixed; top: 0; left: 0; width: 100%; height: 100%; background: rgba(0,0,0,0.55); backdrop-filter: blur(4px); display: flex; justify-content: center; align-items: center; z-index: 1000; }
    .modal { background: var(--surface-modal); color: var(--text-primary); border: 1px solid var(--border); width: 90%; max-width: 480px; border-radius: var(--radius-lg, 18px); box-shadow: 0 24px 60px rgba(0,0,0,0.35); overflow: hidden; }

    .header { padding: 18px 24px; border-bottom: 1px solid var(--border); display: flex; justify-content: space-between; align-items: center; }
    .header h2 { margin: 0; font-size: 1.05rem; font-weight: 600; color: var(--text-primary); }
    .close-btn { background: none; border: none; cursor: pointer; color: var(--text-muted); transition: 0.15s; display: flex; padding: 4px; border-radius: 6px; }
    .close-btn:hover { color: var(--text-primary); background: var(--surface-hover); }

    .form-body { padding: 22px 24px; display: flex; flex-direction: column; gap: 16px; }

    label, .lbl { font-size: 0.8rem; font-weight: 500; color: var(--text-secondary); display: flex; flex-direction: column; gap: 7px; }
    input, textarea { padding: 11px 12px; border-radius: var(--radius-sm, 8px); border: 1px solid var(--border); background: var(--input-bg); color: var(--text-primary); font-family: inherit; font-size: 0.95rem; transition: 0.15s; }
    input::placeholder, textarea::placeholder { color: var(--text-faint); }
    textarea { resize: none; }
    input:focus, textarea:focus { border-color: var(--border-strong); outline: none; box-shadow: 0 0 0 3px color-mix(in srgb, var(--color-primary) 22%, transparent); }

    .row { display: flex; gap: 16px; }
    .row label, .row .lbl { flex: 1; }
    .lbl :global(.stepper) { align-self: flex-start; }

    .prio-selector { display: flex; background: var(--input-bg); border: 1px solid var(--border); padding: 3px; border-radius: var(--radius-sm, 8px); }
    .prio-selector button { flex: 1; border: none; background: transparent; padding: 8px; font-size: 0.8rem; font-weight: 500; cursor: pointer; border-radius: 6px; color: var(--text-muted); transition: 0.15s; }
    .prio-selector button.selected { background: var(--surface-hover); color: var(--p-color); font-weight: 600; box-shadow: 0 1px 3px rgba(0,0,0,0.15); }

    .footer { padding: 16px 24px; border-top: 1px solid var(--border); text-align: right; }
    .save-btn { background: var(--color-primary); color: var(--on-primary); border: none; padding: 11px 20px; border-radius: 999px; font-size: 0.92rem; font-weight: 600; cursor: pointer; display: inline-flex; align-items: center; gap: 8px; transition: 0.15s; }
    .save-btn:hover { filter: brightness(1.06); }
</style>
