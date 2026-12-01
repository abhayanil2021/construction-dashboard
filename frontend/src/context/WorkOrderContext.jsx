import { createContext, useContext, useState } from "react";

const WorkOrderContext = createContext();

export function WorkOrderProvider({ children }) {

    const [draft, setDraft] = useState({
        contractor: "",
        workOrderNo: "",
        date: "",
        remarks: "",
        boqItems: []
    });

    return (

        <WorkOrderContext.Provider
            value={{
                draft,
                setDraft
            }}
        >

            {children}

        </WorkOrderContext.Provider>

    );

}

export function useWorkOrder() {

    return useContext(WorkOrderContext);

}