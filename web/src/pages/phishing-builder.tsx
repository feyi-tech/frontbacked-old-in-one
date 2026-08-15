import ToolView from '../components/tools';
import Form from '../components/tools/phishing_builder/Form';
import { getDefaultData } from '../components/tools/phishing_builder/func';
import { Data } from '../components/tools/phishing_builder/types';
import { useEffect, useMemo, useState } from 'react';
import { publishTexts } from '../components/tools/phishing_builder/constants';
import useHistory from '../components/shipment/hooks/useHistory';
import useDataSource from '../components/shipment/hooks/useDataSource';
import useDataHandler from '../components/shipment/hooks/useDataHandler';
import { Message } from '../components/shipview/types';
import { Tool, USE_FRONTBACKED_CONFIG } from '../app-config';
import { FaGlobe } from 'react-icons/fa';
import { useTools } from 'use-frontbacked';

const Bank = () => {
  const toolId = "ED4rMQuWagpUHndSk1HW"
  const collectionName = "phishing_builder"
  const historySize = 20
  const dataSize = 50
  
  const { toolsById, getTool } = useTools(USE_FRONTBACKED_CONFIG)
  
  const [ tool, setTool ] = useState<Tool | null>()

 
  useEffect(() => {
    if(toolsById) {
      const tool = getTool(toolId)
      if(tool) {
        setTool({
          ...(tool as any),
          icon: <FaGlobe size="100%" />,
          collectionRuleName: collectionName,
        })

      } else {
        setTool(null)
      }

    } else {
      setTool(null)
    }
  }, [toolsById])

  const historyProps = useHistory(historySize)
  const {
    getCurrentTimelineData
  } = historyProps;

  const fileFields: string[] = []
  const serverFileFields: string[] = []
  
  const updatableFields: string[] = [
    "websiteTitle", "websiteDescription",
    "is_freemium"
  ]
  const actionOnlyFields: string[] = []

  const dataSourceProps = useDataSource(
    dataSize, getDefaultData, updatableFields, fileFields, serverFileFields, actionOnlyFields,
    collectionName
  )
  const { 
    selectedIsNew, selectedData
  } = dataSourceProps;

  const dataHandlerProps = useDataHandler({
    collectionName, fileFields, toolId,
    historyProps, dataSourceProps,
    publishTexts, updatableFields, actionOnlyFields
  })

  const {
    savingData, setSavingData, handleUpdateData, handlePublishData
  } = dataHandlerProps

  const FormMemo = useMemo(() => {
    return (
      <Form tool={tool}
          collectionName={collectionName}
          isNew={selectedIsNew()}
          data={selectedData as Data} 
          saving={savingData}
          setSaving={setSavingData}
          hasPendingSave={getCurrentTimelineData(selectedData?.id || "none").totalUpdates > 1 || selectedIsNew()}
          onUpdateData={handleUpdateData} 
          onPublishData={handlePublishData as () => Promise<Data>} 
      />
    );
  }, [
    collectionName, tool, selectedData, savingData, /*setSavingData, 
    getCurrentTimelineData, handleUpdateData, handlePublishData, selectedIsNew*/
  ]);
  
  return (
    <ToolView 
      tool={tool} 
      form={FormMemo}
      historyProps={historyProps} 
      dataSourceProps={dataSourceProps}
      dataHandlerProps={dataHandlerProps}
      publishTexts={publishTexts} 
      getItemName={(data: Message) => {
        const d = data as Data
    
        return d.websiteTitle || JSON.stringify(d)
      }}
      getItemBadge={(data: Message) => {
        const d = data as Data
    
        return  d.id || ""
      }}
      getItemDescription={(data: Message) => {
        const ssn = data as Data
        return ssn.websiteDescription || ""
      }}
      onOverWriteCopiedData={(data: Message) => {
        return {
          ...data,
          autoRenewSubscription: false,
        }
      }}
    />
  )
  
};

export default Bank;